import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import JSZip from 'jszip';
import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { supabase } from '@/lib/supabase';
import { connectDrive, getToken, preloadGis, uploadAudio } from '@/lib/drive';
import { saveMedia } from '@/features/offline/media';
import { buildMediaIndex, lookupMedia, readAnkiCollection } from './ankiParser';
import { planRepair, repairedRefs, type SavedAudio } from './repairAudio';

const MIME: Record<string, string> = { mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac' };
const PAGE = 1000;
const AT_ONCE = 4; // fichas a la vez

async function savedCards(): Promise<SavedAudio[]> {
  const all: SavedAudio[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('flashcards')
      .select('id,front,back,audio_ref,back_audio_ref')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as SavedAudio[]));
    if ((data?.length ?? 0) < PAGE) return all;
  }
}

export default function AudioRepair() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [needsDrive, setNeedsDrive] = useState(false);

  async function repair(file: File) {
    setBusy(true);
    setMsg({ ok: true, text: 'Leyendo el mazo…' });
    try {
      try {
        await getToken();
      } catch (e) {
        await preloadGis().catch(() => {});
        setNeedsDrive(true);
        throw e;
      }
      const zip = await JSZip.loadAsync(file);
      const dbFile = zip.file('collection.anki21') ?? (zip.file('collection.anki21b') ? null : zip.file('collection.anki2'));
      if (!dbFile) throw new Error('Exporta el mazo marcando "Soporte para versiones anteriores de Anki".');
      const SQL = await initSqlJs({ locateFile: () => sqlWasmUrl });
      const db = new SQL.Database(await dbFile.async('uint8array'));
      let anki;
      try {
        anki = readAnkiCollection(db).cards;
      } finally {
        db.close();
      }
      const index = buildMediaIndex((await zip.file('media')?.async('text')) ?? null);
      const { matched, repairs } = planRepair(await savedCards(), anki);
      if (!matched) throw new Error('Ninguna de tus fichas coincide con ese archivo. Elige el mismo mazo que importaste.');

      // Cada archivo se sube una sola vez, aunque lo usen varias fichas
      const uploads = new Map<string, Promise<string>>();
      const upload = (name: string) => {
        let p = uploads.get(name);
        if (!p) {
          p = (async () => {
            const zipKey = lookupMedia(index, name);
            const entry = zipKey ? zip.file(zipKey) : null;
            if (!entry) throw new Error(`Falta ${name} en el archivo`);
            const blob = new Blob([await entry.async('blob')], { type: MIME[name.split('.').pop()!.toLowerCase()] ?? 'audio/mpeg' });
            const ref = await uploadAudio(blob);
            await saveMedia(ref, blob).catch(() => {});
            return ref;
          })();
          uploads.set(name, p);
        }
        return p;
      };

      let fixed = 0;
      let failed = 0;
      for (let i = 0; i < repairs.length; i += AT_ONCE) {
        await Promise.all(
          repairs.slice(i, i + AT_ONCE).map(async (r) => {
            try {
              const refs = await repairedRefs(r, upload);
              const { error } = await supabase.from('flashcards').update(refs).eq('id', r.card.id);
              if (error) throw new Error(error.message);
              fixed++;
            } catch (e) {
              console.error('No se pudo reparar la ficha:', e);
              failed++;
            }
          }),
        );
        setMsg({ ok: true, text: `Reparando ${fixed + failed} de ${repairs.length}… Deja la app abierta.` });
      }
      setMsg({
        ok: !failed,
        text: !repairs.length
          ? `Las ${matched} fichas de ese mazo ya tienen todos sus audios y su traducción.`
          : `Listo: ${fixed} fichas reparadas.${failed ? ` ${failed} fallaron: elige el archivo otra vez para seguir.` : ''}`,
      });
      await qc.invalidateQueries({ queryKey: ['flashcards'] });
      void qc.invalidateQueries({ queryKey: ['offline'] });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || 'No se pudo reparar.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block cursor-pointer rounded-2xl border border-slate-200 px-4 py-3 text-center text-sm font-bold dark:border-slate-700">
        {busy ? 'Reparando…' : '🔧 Reparar audios y traducción con el .apkg'}
        <input
          type="file"
          accept=".apkg"
          disabled={busy}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void repair(f);
          }}
        />
      </label>
      {needsDrive && (
        <button
          onClick={() =>
            void connectDrive()
              .then(() => {
                setNeedsDrive(false);
                setMsg({ ok: true, text: 'Drive conectado. Elige el archivo otra vez.' });
              })
              .catch((e) => setMsg({ ok: false, text: (e as Error).message }))
          }
          className="w-full rounded-2xl bg-sky-500 py-3 text-sm font-bold text-white"
        >
          Conectar Google Drive
        </button>
      )}
      {msg && <p className={`text-sm font-bold ${msg.ok ? 'text-green-600' : 'text-red-500'}`}>{msg.text}</p>}
    </div>
  );
}

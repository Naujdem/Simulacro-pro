import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import JSZip from 'jszip';
import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { buildMediaIndex, lookupMedia, readAnkiCollection } from '@/features/flashcards/ankiParser';
import { imageUrlFor } from '@/lib/drive';
import { cardRefs, matchMedia, missingRefs, saveMedia } from './media';
import { loadSnapshot, refreshSnapshot } from './snapshot';

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
};

/** La copia de las fichas se refresca sola al entrar con internet. */
export default function OfflinePanel() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const state = useQuery({
    queryKey: ['offline'],
    networkMode: 'always',
    queryFn: async () => {
      let online = navigator.onLine;
      let snapshot = await loadSnapshot();
      if (online) {
        try {
          snapshot = await refreshSnapshot();
        } catch {
          online = false;
        }
      }
      if (!snapshot) return { online, total: 0, missing: 0 };
      return { online, total: cardRefs(snapshot.cards).length, missing: (await missingRefs(snapshot.cards)).length };
    },
  });

  const work = async (job: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      await navigator.storage?.persist?.(); // para que el celular no borre lo guardado
      setMsg({ ok: true, text: await job() });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message || 'No se pudo completar.' });
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ['offline'] });
    }
  };

  const fromApkg = (file: File) =>
    work(async () => {
      const snapshot = await loadSnapshot();
      if (!snapshot) throw new Error('Abre Fichas con internet una vez y vuelve a intentarlo.');
      setMsg({ ok: true, text: 'Leyendo el mazo…' });
      const zip = await JSZip.loadAsync(file);
      const db21b = zip.file('collection.anki21b');
      const dbFile = zip.file('collection.anki21') ?? (db21b ? null : zip.file('collection.anki2'));
      if (!dbFile) throw new Error('Exporta el mazo marcando "Soporte para versiones anteriores de Anki".');
      const SQL = await initSqlJs({ locateFile: () => sqlWasmUrl });
      const db = new SQL.Database(await dbFile.async('uint8array'));
      let cards;
      try {
        cards = readAnkiCollection(db).cards;
      } finally {
        db.close();
      }
      const index = buildMediaIndex((await zip.file('media')?.async('text')) ?? null);
      let saved = 0;
      const wanted = [...matchMedia(snapshot.cards, cards)];
      for (const [i, [ref, name]] of wanted.entries()) {
        const zipKey = lookupMedia(index, name);
        const entry = zipKey ? zip.file(zipKey) : null;
        if (!entry) continue;
        await saveMedia(ref, new Blob([await entry.async('blob')], { type: MIME[name.split('.').pop()!.toLowerCase()] ?? '' }));
        saved++;
        if (i % 50 === 0) setMsg({ ok: true, text: `Guardando ${i} de ${wanted.length}…` });
      }
      if (!saved) throw new Error('Ese archivo no trae los audios o imágenes de tus fichas. Expórtalo incluyendo los archivos multimedia.');
      return `Listo: ${saved} audios e imágenes guardados desde el archivo.`;
    });

  const fromDrive = () =>
    work(async () => {
      const snapshot = await loadSnapshot();
      const refs = snapshot ? await missingRefs(snapshot.cards) : [];
      let done = 0;
      let failed = 0;
      for (let i = 0; i < refs.length; i += 4) {
        await Promise.all(
          refs.slice(i, i + 4).map(async (ref) => {
            try {
              await saveMedia(ref, await (await fetch(await imageUrlFor(ref))).blob());
              done++;
            } catch {
              failed++;
            }
          }),
        );
        setMsg({ ok: true, text: `Descargando ${done + failed} de ${refs.length}…` });
      }
      if (failed) throw new Error(`Se descargaron ${done}; ${failed} fallaron. Revisa tu conexión y Google Drive.`);
      return `Listo: ${done} archivos descargados.`;
    });

  const d = state.data;
  return (
    <div className="space-y-2">
      <button
        onClick={() => setOpen(!open)}
        className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm font-bold dark:border-slate-700"
      >
        📴 Usar sin internet{d && !d.online ? ' (sin conexión)' : ''}
      </button>
      {open && d && (
        <div className="space-y-3 rounded-2xl bg-white p-4 text-sm shadow-sm dark:bg-slate-800">
          <p className="font-bold">
            {d.total === 0
              ? 'Tus fichas ya quedan guardadas en este dispositivo.'
              : d.missing === 0
                ? 'Todo está guardado: puedes estudiar sin internet.'
                : `Fichas guardadas. Faltan ${d.missing} de ${d.total} audios e imágenes.`}
          </p>
          {d.missing > 0 && (
            <>
              <label className="block cursor-pointer rounded-2xl bg-sky-500 py-3 text-center font-bold text-white">
                📦 Tomarlos de mi archivo .apkg
                <input
                  type="file"
                  accept=".apkg"
                  disabled={busy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void fromApkg(f);
                  }}
                />
              </label>
              <button
                onClick={() => void fromDrive()}
                disabled={busy || !d.online}
                className="w-full rounded-2xl border border-slate-200 py-3 font-bold disabled:opacity-50 dark:border-slate-700"
              >
                ⬇️ Descargar de Drive lo que falta
              </button>
            </>
          )}
          {msg && <p className={`font-bold ${msg.ok ? 'text-green-600' : 'text-red-500'}`}>{msg.text}</p>}
        </div>
      )}
    </div>
  );
}

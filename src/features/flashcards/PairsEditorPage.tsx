import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { cleanDeckName, ensureDeckSettings, fetchDeckCards, fetchMazoWords, fetchStatRows } from './api';
import { DEFAULT_SETTINGS } from './decks';
import FichaPicker from './FichaPicker';
import { FICHA_SIZE, fichaName, groupMazos, isFicha, isNumbered, mazoOf, openFicha } from './fichas';
import { findRepeat, parsePairs, wordKey, type Pair } from './pairs';

const DEFAULT_DECK = 'Confusas';
const PAGE_ROWS = 50;

interface Row extends Pair {
  key: number;
  id?: string; // sin id = todavía no está guardada
  saved?: Pair; // cómo está en la base de datos
}

let nextKey = 0;
const emptyRow = (p: Pair = { front: '', back: '' }): Row => ({ key: ++nextKey, ...p });

const isDirty = (r: Row) =>
  r.saved ? r.front !== r.saved.front || r.back !== r.saved.back : r.front.trim() !== '' || r.back.trim() !== '';

const field = 'w-full resize-none bg-transparent px-1 py-2 outline-none';

export default function PairsEditorPage() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [dirty, setDirty] = useState(false);

  const stats = useQuery({ queryKey: ['flashcards', 'stats'], queryFn: fetchStatRows });
  const mazos = stats.data ? groupMazos(stats.data.rows.map((r) => r.deck)) : null;

  const asked = cleanDeckName(params.get('deck') ?? '') || DEFAULT_DECK;
  // Al entrar por un mazo se abre una ficha suya; si tiene palabras sueltas, esas
  const [start, setStart] = useState<string | null>(null);
  if (mazos && start === null) {
    setStart(isFicha(asked) || mazos.get(asked)?.loose ? asked : openFicha(asked, mazos.get(asked)));
  }
  const deck = start;
  const [session, setSession] = useState(0); // cada ficha elegida abre un editor limpio
  const [renamed, setRenamed] = useState<string | null>(null); // nombre que tomó al guardar su primera palabra

  // Clave aparte y sin recargas automáticas: recargar mientras escribes borraría tus cambios.
  const cards = useQuery({
    queryKey: ['pairs-editor', deck],
    queryFn: () => fetchDeckCards(deck),
    enabled: !!deck,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const canLeave = () => !dirty || window.confirm('Tienes cambios sin guardar. ¿Salir sin guardar?');

  const choose = (name: string) => {
    if (!canLeave()) return;
    setDirty(false);
    setRenamed(null);
    setSession((n) => n + 1);
    setStart(name);
    setParams({ deck: name }, { replace: true });
  };

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4 pb-28">
      <button onClick={() => canLeave() && nav('/flashcards')} className="text-sm font-bold text-sky-500">
        ← Fichas
      </button>
      <h1 className="text-2xl font-bold">Editor de parejas</h1>

      {mazos && deck && <FichaPicker mazos={mazos} value={renamed ?? deck} onChange={choose} />}
      {isFicha(deck) && (cards.data?.length ?? 0) > FICHA_SIZE && (
        <p className="text-sm font-bold text-amber-600">Esta ficha tiene más de {FICHA_SIZE} palabras: en Unir saldrá en varias rondas.</p>
      )}

      {(stats.isLoading || cards.isLoading) && <p className="text-slate-500">Cargando…</p>}
      {(stats.error || cards.error) && <p className="text-sm font-bold text-red-500">No se pudieron cargar las fichas.</p>}
      {deck && cards.data && (
        <Editor
          key={`${session}:${deck}`}
          deck={deck}
          initial={cards.data}
          fichas={mazos?.get(mazoOf(deck))?.fichas.map((f) => f.name) ?? []}
          onDirty={setDirty}
          onNamed={(name) => {
            setRenamed(name);
            setParams({ deck: name }, { replace: true });
          }}
        />
      )}
    </div>
  );
}

function Editor({
  deck,
  initial,
  fichas,
  onDirty,
  onNamed,
}: {
  deck: string;
  initial: { id: string; front: string; back: string }[];
  fichas: string[];
  onDirty: (d: boolean) => void;
  onNamed: (name: string) => void;
}) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => [
    emptyRow(),
    ...initial.map((c) => ({
      key: ++nextKey,
      id: c.id,
      front: c.front,
      back: c.back ?? '',
      saved: { front: c.front, back: c.back ?? '' },
    })),
  ]);
  const [visible, setVisible] = useState(PAGE_ROWS);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = useRef(false);
  const target = useRef(deck); // dónde se guarda; cambia cuando una ficha nueva recibe nombre
  const mazo = mazoOf(deck);
  const words = useQuery({ queryKey: ['flashcards', 'words', mazo], queryFn: () => fetchMazoWords(mazo) });

  const dirtyCount = rows.filter(isDirty).length;

  useEffect(() => {
    onDirty(dirtyCount > 0 || paste.trim() !== '');
  }, [dirtyCount, paste, onDirty]);

  // Aviso del navegador si recargas o cierras con cambios sin guardar
  useEffect(() => {
    if (dirtyCount === 0 && !paste.trim()) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyCount, paste]);

  const change = (key: number, patch: Partial<Pair>) => {
    setMsg(null);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const addRows = (pairs: Row[]) => {
    setRows((rs) => [...pairs, ...rs]);
    setVisible((v) => v + pairs.length);
  };

  const addPasted = () => {
    const { pairs, skipped } = parsePairs(paste);
    if (pairs.length) addRows(pairs.map((p) => emptyRow(p)));
    setPaste(skipped.join('\n')); // lo que no se entendió queda ahí para corregirlo
    setShowPaste(skipped.length > 0);
    setMsg(
      skipped.length
        ? { ok: false, text: `Se añadieron ${pairs.length}. Revisa las ${skipped.length} líneas que quedaron: falta el “=”.` }
        : { ok: true, text: `Se añadieron ${pairs.length}. Toca “Guardar” para terminar.` },
    );
  };

  const removeRow = async (row: Row) => {
    if (row.id) {
      if (!window.confirm(`¿Eliminar la ficha “${row.saved?.front}”? Se borra también su progreso.`)) return;
      const { error } = await supabase.from('flashcards').delete().eq('id', row.id);
      if (error) {
        setMsg({ ok: false, text: 'No se pudo eliminar. Intenta de nuevo.' });
        return;
      }
      void qc.invalidateQueries({ queryKey: ['flashcards'] });
    }
    setRows((rs) => rs.filter((r) => r.key !== row.key));
  };

  const save = async () => {
    if (busy.current) return; // evita guardar dos veces con un doble toque
    const changed = rows.filter(isDirty);
    if (changed.some((r) => !r.front.trim() || !r.back.trim())) {
      setMsg({ ok: false, text: 'Hay parejas incompletas: cada una necesita inglés y español.' });
      return;
    }
    busy.current = true;
    setSaving(true);
    setMsg(null);

    const done = new Map<number, Row>(); // filas ya guardadas
    const skipped = new Set<number>(); // palabras nuevas que ya existían
    try {
      // No se repite la palabra en ninguna ficha del mazo (se consulta de nuevo por si cambió)
      const news = changed.filter((r) => !r.id).sort((a, b) => a.key - b.key); // queda la que escribiste primero
      const known = new Set([
        ...rows.filter((r) => r.id).map((r) => wordKey(r.front)),
        ...(news.length ? (await fetchMazoWords(mazo)).filter((w) => !rows.some((r) => r.id === w.id)).map((w) => wordKey(w.front)) : []),
      ]);
      const fresh: Row[] = [];
      for (const r of news) {
        const k = wordKey(r.front);
        if (known.has(k)) skipped.add(r.key);
        else {
          known.add(k);
          fresh.push(r);
        }
      }

      // Solo se cambia el texto: el progreso, el audio y la imagen se conservan.
      for (const r of changed.filter((r) => r.id)) {
        const pair = { front: r.front.trim(), back: r.back.trim() };
        const { error } = await supabase.from('flashcards').update(pair).eq('id', r.id!);
        if (error) throw error;
        done.set(r.key, { ...r, ...pair, saved: pair });
      }

      // Una ficha nueva toma el nombre de la primera palabra que escribiste
      let into = target.current;
      if (fresh.length && initial.length === 0 && isNumbered(into) && !fichas.includes(into)) {
        const first = fresh.reduce((a, b) => (a.key < b.key ? a : b));
        into = fichaName(mazoOf(into), first.front, fichas);
      }

      for (let i = 0; i < fresh.length; i += 500) {
        const batch = fresh.slice(i, i + 500);
        const { data, error } = await supabase
          .from('flashcards')
          .insert(batch.map((r) => ({ front: r.front.trim(), back: r.back.trim(), deck: into })))
          .select('id,front,back');
        if (error) throw error;
        // Se emparejan por palabra: no se repiten dentro de lo que se guarda
        const ids = new Map((data ?? []).map((d) => [wordKey(d.front as string), d.id as string]));
        for (const r of batch) {
          const pair = { front: r.front.trim(), back: r.back.trim() };
          done.set(r.key, { ...r, ...pair, id: ids.get(wordKey(pair.front)), saved: pair });
        }
      }
      if (fresh.length) {
        await ensureDeckSettings([into], DEFAULT_SETTINGS);
        if (into !== target.current) {
          target.current = into;
          onNamed(into);
        }
      }

      setMsg({
        ok: true,
        text:
          `Guardadas: ${done.size}.` +
          (skipped.size ? ` Sin duplicar (ya estaban): ${skipped.size}.` : ''),
      });
    } catch {
      setMsg({ ok: false, text: 'No se pudo guardar todo. Lo que falta sigue aquí: intenta de nuevo.' });
    } finally {
      setRows((rs) => rs.filter((r) => !skipped.has(r.key)).map((r) => done.get(r.key) ?? r));
      if (done.size) void qc.invalidateQueries({ queryKey: ['flashcards'] });
      setSaving(false);
      busy.current = false;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button onClick={() => addRows([emptyRow()])} className="rounded-2xl bg-sky-500 px-4 py-2 text-sm font-bold text-white">
          + Añadir pareja
        </button>
        <button
          onClick={() => setShowPaste(!showPaste)}
          className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700"
        >
          📋 Pegar varias
        </button>
      </div>

      {showPaste && (
        <div className="space-y-2">
          <textarea
            rows={6}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={'slice = cortar en rebanadas\nsplit = dividir, partir\nblame = culpar'}
            className="w-full rounded-2xl border border-slate-200 bg-transparent p-3 outline-none focus:border-sky-400 dark:border-slate-600"
          />
          <button
            onClick={addPasted}
            disabled={!paste.trim()}
            className="rounded-2xl bg-sky-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Añadir a la lista
          </button>
        </div>
      )}

      <ul className="space-y-3">
        {rows.slice(0, visible).map((r) => {
          const repeat = findRepeat(r, rows, words.data ?? [], target.current);
          return (
          <li
            key={r.key}
            className={`flex items-start gap-2 rounded-2xl bg-white p-3 shadow-sm dark:bg-slate-800 ${repeat ? 'ring-2 ring-amber-500' : ''}`}
          >
            <div className="min-w-0 flex-1">
              <textarea
                rows={r.front.split('\n').length}
                value={r.front}
                onChange={(e) => change(r.key, { front: e.target.value })}
                placeholder="Palabra en inglés"
                aria-label="Palabra en inglés"
                lang="en"
                autoCapitalize="off"
                className={`${field} font-bold`}
              />
              <hr className="border-slate-300 dark:border-slate-600" />
              <textarea
                rows={r.back.split('\n').length}
                value={r.back}
                onChange={(e) => change(r.key, { back: e.target.value })}
                placeholder="Palabra en español"
                aria-label="Palabra en español"
                autoCapitalize="off"
                className={field}
              />
              {repeat && (
                <p role="alert" className="px-1 pt-1 text-xs font-bold text-amber-600">
                  ⚠️{' '}
                  {repeat === 'lista'
                    ? 'Ya la escribiste en esta lista'
                    : repeat === target.current
                      ? 'Ya está en esta ficha'
                      : `Ya está en ${repeat.split('::').join(' › ')}`}
                  {r.id ? '.' : ': no se guardará repetida.'}
                </p>
              )}
            </div>
            <button aria-label="Eliminar pareja" disabled={saving} onClick={() => void removeRow(r)} className="px-1 text-lg disabled:opacity-50">
              🗑️
            </button>
          </li>
          );
        })}
      </ul>

      {rows.length > visible && (
        <button
          onClick={() => setVisible((v) => v + PAGE_ROWS)}
          className="w-full rounded-2xl border border-slate-200 py-3 text-sm font-bold dark:border-slate-700"
        >
          Mostrar más ({rows.length - visible} restantes)
        </button>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="mx-auto max-w-lg space-y-2">
          {msg && <p className={`text-sm font-bold ${msg.ok ? 'text-green-600' : 'text-red-500'}`}>{msg.text}</p>}
          <button
            onClick={() => void save()}
            disabled={saving || dirtyCount === 0}
            className="w-full rounded-2xl bg-green-500 py-3 font-bold text-white disabled:opacity-50"
          >
            {saving ? 'Guardando…' : dirtyCount ? `Guardar (${dirtyCount})` : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

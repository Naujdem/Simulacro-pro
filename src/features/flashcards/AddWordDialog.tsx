import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { ensureDeckSettings, fetchMazoWords, fetchStatRows } from './api';
import { DEFAULT_SETTINGS, inScope } from './decks';
import FichaPicker from './FichaPicker';
import { fichaName, groupMazos, isNumbered, mazoOf, openFicha } from './fichas';
import { wordKey } from './pairs';

const DEFAULT_MAZO = 'Confusas';
const field = 'w-full rounded-2xl border border-slate-200 bg-transparent p-3 outline-none focus:border-sky-400 dark:border-slate-600';

/** Copia una palabra (con su audio) a la ficha elegida. La original no se toca. */
export default function AddWordDialog({
  word,
  translation,
  audio,
  onClose,
}: {
  word: string;
  translation: string;
  audio: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [front, setFront] = useState(word);
  const [back, setBack] = useState(translation);
  const [chosen, setChosen] = useState<string | null>(null);

  const stats = useQuery({ queryKey: ['flashcards', 'stats'], queryFn: fetchStatRows });
  const mazos = stats.data ? groupMazos(stats.data.rows.map((r) => r.deck)) : null;
  const target = chosen ?? (mazos ? openFicha(DEFAULT_MAZO, mazos.get(DEFAULT_MAZO)) : null);

  // Aviso antes de añadir: ¿la palabra ya está en alguna ficha de ese mazo?
  const mazoName = target ? mazoOf(target) : '';
  const words = useQuery({ queryKey: ['flashcards', 'words', mazoName], queryFn: () => fetchMazoWords(mazoName), enabled: !!mazoName });
  const repeated = words.data?.find((w) => wordKey(w.front) === wordKey(front))?.deck;

  const save = useMutation({
    mutationFn: async (chosenDeck: string) => {
      const mazo = mazoOf(chosenDeck);
      // No se repite la palabra en ninguna ficha del mismo mazo
      const same = await supabase
        .from('flashcards')
        .select('deck')
        .ilike('front', front.trim().replace(/[\\%_]/g, (c) => '\\' + c));
      if (same.error) throw same.error;
      const found = same.data?.find((c) => inScope(c.deck as string | null, mazo));
      if (found) return { added: false, deck: found.deck as string };

      // Una ficha nueva toma el nombre de su primera palabra
      const fichas = mazos?.get(mazo)?.fichas.map((f) => f.name) ?? [];
      const isNew = isNumbered(chosenDeck) && !fichas.includes(chosenDeck);
      const deck = isNew ? fichaName(mazo, front, fichas) : chosenDeck;

      const { error } = await supabase.from('flashcards').insert({ front: front.trim(), back: back.trim(), deck, audio_ref: audio });
      if (error) throw error;
      await ensureDeckSettings([deck], DEFAULT_SETTINGS);
      return { added: true, deck };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['flashcards'] }),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <form
        className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-5 shadow-xl dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (target && !repeated && front.trim() && back.trim()) save.mutate(target);
        }}
      >
        <h2 className="text-lg font-bold">Añadir a una ficha</h2>
        {save.data ? (
          <p className="font-bold text-green-600">
            {save.data.added ? 'Añadida a' : 'Ya estaba en'} {save.data.deck.split('::').join(' › ')}
          </p>
        ) : (
          <>
            <input aria-label="Palabra en inglés" lang="en" value={front} onChange={(e) => setFront(e.target.value)} className={`${field} font-bold`} />
            <input aria-label="Palabra en español" value={back} onChange={(e) => setBack(e.target.value)} className={field} />
            {mazos && target ? <FichaPicker mazos={mazos} value={target} onChange={setChosen} blockFull /> : <p className="text-slate-500">Cargando mazos…</p>}
            {repeated && (
              <p role="alert" className="text-sm font-bold text-amber-600">
                ⚠️ Ya está en {repeated.split('::').join(' › ')}: no se añade repetida.
              </p>
            )}
          </>
        )}
        {(save.isError || stats.isError) && <p className="text-sm font-bold text-red-500">No se pudo. Intenta de nuevo.</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-2xl border py-3 font-bold">
            {save.data ? 'Cerrar' : 'Cancelar'}
          </button>
          {!save.data && (
            <button
              type="submit"
              disabled={save.isPending || !target || !!repeated || !front.trim() || !back.trim()}
              className="flex-1 rounded-2xl bg-sky-500 py-3 font-bold text-white disabled:opacity-50"
            >
              {save.isPending ? 'Guardando…' : 'Añadir'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

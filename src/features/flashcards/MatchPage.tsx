import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchDeckCards, fetchStatRows } from './api';
import { DECK_NONE } from './columns';
import { inScope } from './decks';
import { isFicha, mazoOf } from './fichas';
import { buildRounds, playablePairs, shuffle } from './match';
import { wordKey, type Pair } from './pairs';

export default function MatchPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const deck = params.get('deck') ?? '';
  const [game, setGame] = useState(0); // cambia al "Jugar otra vez"
  const [mistakes, setMistakes] = useState<Pair[] | null>(null); // jugar solo las que costaron

  const cards = useQuery({
    queryKey: ['match', deck],
    networkMode: 'always',
    queryFn: async () => {
      if (deck === DECK_NONE) return fetchDeckCards(null);
      // El mazo y todo lo que tiene dentro (sus fichas)
      const { rows } = await fetchStatRows();
      const names = [...new Set(rows.map((r) => r.deck))].filter((d): d is string => inScope(d, deck));
      return (await Promise.all(names.map(fetchDeckCards))).flat();
    },
    enabled: !!deck,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const pairs = useMemo(() => playablePairs(cards.data ?? []), [cards.data]);
  const playing = mistakes ?? pairs;

  return (
    <div className="mx-auto max-w-lg space-y-4 p-4">
      <button onClick={() => nav(deck ? `/flashcards?deck=${encodeURIComponent(deck)}` : '/flashcards')} className="text-sm font-bold text-sky-500">
        ← Volver
      </button>
      <h1 className="text-2xl font-bold">Unir</h1>

      {cards.isLoading && <p className="text-slate-500">Cargando…</p>}
      {cards.error && <p className="text-sm font-bold text-red-500">No se pudieron cargar las fichas.</p>}
      {cards.data && pairs.length < 2 && isFicha(deck) && (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-800">
          <p className="text-slate-500">Esta ficha tiene una sola palabra: añade al menos otra para poder unir.</p>
          <button onClick={() => nav(`/flashcards/editor?deck=${encodeURIComponent(deck)}`)} className="w-full rounded-2xl bg-sky-500 py-3 font-bold text-white">
            ✏️ Añadir palabras
          </button>
          <button onClick={() => nav(`/flashcards/match?deck=${encodeURIComponent(mazoOf(deck))}`)} className="w-full rounded-2xl bg-green-500 py-3 font-bold text-white">
            🔗 Unir todo el mazo
          </button>
        </div>
      )}
      {(cards.data || !deck) && pairs.length < 2 && !isFicha(deck) && (
        <p className="rounded-2xl bg-white p-4 text-slate-500 shadow-sm dark:bg-slate-800">
          Este mazo necesita al menos 2 parejas cortas (máximo 80 letras por lado).
        </p>
      )}

      {pairs.length >= 2 && (
        <Game
          key={game}
          pairs={playing}
          onAgain={(failed) => {
            // Con una sola fallada se suman otras para que haya de dónde elegir
            const extra = failed.length === 1 ? shuffle(pairs.filter((p) => p.front !== failed[0].front))
                  // primero las de su misma ficha
                  .sort((a, b) => Number(b.group === failed[0].group) - Number(a.group === failed[0].group))
                  .slice(0, 2) : [];
            setMistakes(failed.length ? [...failed, ...extra] : null);
            setGame((g) => g + 1);
          }}
        />
      )}
    </div>
  );
}

function Game({ pairs, onAgain }: { pairs: Pair[]; onAgain: (failed: Pair[]) => void }) {
  const [rounds] = useState(() => buildRounds(pairs));
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());

  if (index >= rounds.length) {
    const hard = pairs.filter((p) => failed.has(p.front));
    return (
      <div className="space-y-3 rounded-3xl bg-white p-5 text-center shadow-sm dark:bg-slate-800">
        <p className="text-xl font-bold">{hard.length ? '¡Terminaste!' : '¡Sin errores! 🎉'}</p>
        <p className="text-slate-500">
          {pairs.length - hard.length} de {pairs.length} a la primera
        </p>
        {hard.length > 0 && (
          <>
            <ul className="space-y-1 text-left">
              {hard.map((p) => (
                <li key={`${p.group}|${p.front}`}>
                  <b>{p.front}</b>: {p.back}
                </li>
              ))}
            </ul>
            <button onClick={() => onAgain(hard)} className="w-full rounded-2xl bg-green-500 py-3 font-bold text-white">
              Repetir las que fallé
            </button>
          </>
        )}
        <button onClick={() => onAgain([])} className="w-full rounded-2xl bg-sky-500 py-3 font-bold text-white">
          Jugar todo otra vez
        </button>
      </div>
    );
  }

  return (
    <Round
      key={index}
      pairs={rounds[index]}
      label={`Ronda ${index + 1} de ${rounds.length}`}
      onMistake={(words) => setFailed((f) => new Set([...f, ...words]))}
      onDone={() => setIndex((i) => i + 1)}
    />
  );
}

function Round({
  pairs,
  label,
  onMistake,
  onDone,
}: {
  pairs: Pair[];
  label: string;
  onMistake: (fronts: string[]) => void;
  onDone: () => void;
}) {
  const english = useMemo(() => shuffle(pairs), [pairs]);
  const spanish = useMemo(() => shuffle(pairs), [pairs]);
  const [left, setLeft] = useState<Pair | null>(null);
  const [right, setRight] = useState<Pair | null>(null);
  const [solvedLeft, setSolvedLeft] = useState<Set<Pair>>(new Set());
  const [solvedRight, setSolvedRight] = useState<Set<Pair>>(new Set());
  const [wrong, setWrong] = useState(false);
  const done = solvedLeft.size === pairs.length;

  const choose = (l: Pair | null, r: Pair | null) => {
    setLeft(l);
    setRight(r);
    if (!l || !r) return;
    // Si dos palabras tienen la misma traducción, cualquiera de las dos vale
    if (wordKey(l.back) === wordKey(r.back)) {
      setSolvedLeft((s) => new Set(s).add(l));
      setSolvedRight((s) => new Set(s).add(r));
      setLeft(null);
      setRight(null);
    } else {
      setWrong(true);
      onMistake([l.front, r.front]);
    }
  };

  useEffect(() => {
    if (!wrong) return;
    const t = setTimeout(() => {
      setWrong(false);
      setLeft(null);
      setRight(null);
    }, 700);
    return () => clearTimeout(t);
  }, [wrong]);

  const style = (solved: boolean, selected: boolean) =>
    `flex min-h-[4rem] w-full items-center justify-center break-words rounded-2xl border-2 p-2 text-center text-sm font-bold shadow-sm transition ${
      solved
        ? 'border-green-500 bg-green-50 text-green-700 opacity-50 dark:bg-green-950 dark:text-green-300'
        : selected
          ? wrong
            ? 'border-red-500 bg-red-50 text-red-600 dark:bg-red-950'
            : 'border-sky-500 bg-sky-50 dark:bg-sky-950'
          : 'border-transparent bg-white dark:bg-slate-800'
    }`;

  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-slate-500">{label}</p>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        {english.map((e, i) => {
          const s = spanish[i];
          return [
            <button key={'en' + e.front} lang="en" disabled={wrong || solvedLeft.has(e)} onClick={() => choose(e, right)} className={style(solvedLeft.has(e), left === e)}>
              {e.front}
            </button>,
            <button key={'es' + s.front} disabled={wrong || solvedRight.has(s)} onClick={() => choose(left, s)} className={style(solvedRight.has(s), right === s)}>
              {s.back}
            </button>,
          ];
        })}
      </div>
      {done && (
        <button onClick={onDone} className="w-full rounded-2xl bg-green-500 py-3 font-bold text-white">
          Continuar
        </button>
      )}
    </div>
  );
}

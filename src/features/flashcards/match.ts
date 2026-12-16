// Lógica del juego "Unir": armar rondas y decidir qué palabras repetir.
import { isFicha } from './fichas';
import { parseVocabCard } from './media';
import { wordKey, type Pair } from './pairs';

export const ROUND_SIZE = 6;
const MAX_LENGTH = 80;

/** Solo sirven las fichas cortas; las largas (preguntas, textos) no caben en el juego. */
export function playablePairs(cards: (Pair & { deck?: string | null })[]): Pair[] {
  const seen = new Set<string>();
  const out: Pair[] = [];
  for (const c of cards) {
    // En las fichas de vocabulario se une solo la palabra con su traducción
    const vocab = parseVocabCard(c.back ?? '');
    const front = vocab?.word ?? c.front.trim();
    const back = vocab?.translation ?? (c.back ?? '').trim();
    const k = wordKey(front);
    if (!front || !back || front.length > MAX_LENGTH || back.length > MAX_LENGTH || seen.has(k)) continue;
    seen.add(k);
    out.push(isFicha(c.deck) ? { front, back, group: c.deck! } : { front, back });
  }
  return out;
}

/** Distancia de edición: cuántas letras hay que cambiar para pasar de una palabra a otra. */
export function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Parecidas por ronda; el resto se completa al azar con palabras de cualquier ficha. */
export const SIMILAR_PER_ROUND = 2;

/** Arma las rondas mezclando fichas: unas pocas palabras parecidas y el resto al azar. */
export function buildRounds(pairs: Pair[], random: () => number = Math.random): Pair[][] {
  let pool = shuffle(pairs, random);
  const rounds: Pair[][] = [];
  while (pool.length) {
    const [first, ...rest] = pool;
    const word = wordKey(first.front);
    const score = (p: Pair) => {
      const other = wordKey(p.front);
      return distance(word, other) / Math.max(word.length, other.length);
    };
    const near = [...rest].sort((a, b) => score(a) - score(b)).slice(0, SIMILAR_PER_ROUND);
    const others = shuffle(rest.filter((p) => !near.includes(p)), random).slice(0, ROUND_SIZE - 1 - near.length);
    const round = [first, ...near, ...others];
    rounds.push(round);
    pool = rest.filter((p) => !round.includes(p));
  }
  // Una ronda de una sola pareja no tiene gracia: se le presta una de la anterior
  const last = rounds[rounds.length - 1];
  if (rounds.length > 1 && last.length === 1) last.push(rounds[rounds.length - 2].pop()!);
  return rounds;
}

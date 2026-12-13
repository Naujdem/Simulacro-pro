// Fichas de palabras: mazo → "Ficha N" (unas 6 parejas) → palabras. Cada ficha es un submazo "Mazo::Ficha N",
// así no hace falta cambiar la base de datos.
import { SEP, labelOf, parentOf } from './decks';

export const FICHA_SIZE = 6;
const FICHA_RE = /^Ficha (\d+)$/;

export const isFicha = (deck: string | null | undefined): boolean => !!deck && !!parentOf(deck) && FICHA_RE.test(labelOf(deck));

/** Mazo al que pertenece: el de arriba si es una ficha, o él mismo. */
export const mazoOf = (deck: string): string => (isFicha(deck) ? parentOf(deck)! : deck);

export interface Mazo {
  loose: number; // palabras directamente en el mazo, sin ficha
  fichas: { name: string; count: number }[];
}

export function groupMazos(decks: (string | null)[]): Map<string, Mazo> {
  const counts = new Map<string, number>();
  for (const d of decks) if (d) counts.set(d, (counts.get(d) ?? 0) + 1);

  const out = new Map<string, Mazo>();
  for (const [deck, n] of counts) {
    const name = mazoOf(deck);
    const mazo = out.get(name) ?? { loose: 0, fichas: [] };
    if (name === deck) mazo.loose = n;
    else mazo.fichas.push({ name: deck, count: n });
    out.set(name, mazo);
  }
  for (const m of out.values()) m.fichas.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  return out;
}

export function nextFicha(mazo: string, m: Mazo | undefined): string {
  const last = Math.max(0, ...(m?.fichas ?? []).map((f) => Number(FICHA_RE.exec(labelOf(f.name))![1])));
  return `${mazo}${SEP}Ficha ${last + 1}`;
}

/** La primera ficha con espacio, o una nueva. */
export const openFicha = (mazo: string, m: Mazo | undefined): string =>
  m?.fichas.find((f) => f.count < FICHA_SIZE)?.name ?? nextFicha(mazo, m);

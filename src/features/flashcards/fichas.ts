// Fichas de palabras: mazo → ficha (unas 6 parejas) → palabras. Cada ficha es un submazo que se llama como
// su primera palabra, así no hace falta cambiar la base de datos. "Ficha N" es el nombre provisional
// mientras está vacía (y el de las fichas creadas antes).
import { SEP, labelOf, parentOf } from './decks';

export const FICHA_SIZE = 6;
const FICHA_RE = /^Ficha (\d+)$/;

/** Marca invisible al inicio del nombre: distingue una ficha de un submazo cualquiera (por ejemplo de Anki). */
export const FICHA_MARK = '\u2063';
const MAX_NAME = 30;

/** "Ficha N": ficha vacía todavía sin nombre, o creada antes de nombrarlas por su primera palabra. */
export const isNumbered = (deck: string): boolean => !!parentOf(deck) && FICHA_RE.test(labelOf(deck));

export const isFicha = (deck: string | null | undefined): boolean =>
  !!deck && !!parentOf(deck) && (labelOf(deck).startsWith(FICHA_MARK) || FICHA_RE.test(labelOf(deck)));

/** Nombre de una ficha a partir de su primera palabra, sin repetir uno que ya exista. */
export function fichaName(mazo: string, word: string, taken: string[]): string {
  const clean = word.replace(/:+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
  const used = new Set(taken.map((t) => t.toLowerCase()));
  const base = `${mazo}${SEP}${FICHA_MARK}${clean}`;
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return name;
}

/** ¿`scope` es una ficha, o un mazo hecho solo de fichas? Entonces "Estudiar" abre el juego de unir. */
export function isWordScope(scope: string, decks: (string | null)[]): boolean {
  if (isFicha(scope)) return true;
  const inside = decks.filter((d): d is string => !!d && d.startsWith(scope + SEP));
  return inside.length > 0 && inside.every((d) => isFicha(d) && parentOf(d) === scope);
}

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
  // Cuenta también las fichas con nombre, para que el número provisional no retroceda
  const numbers = (m?.fichas ?? []).map((f) => Number(FICHA_RE.exec(labelOf(f.name))?.[1] ?? 0));
  const last = Math.max(m?.fichas.length ?? 0, ...numbers);
  return `${mazo}${SEP}Ficha ${last + 1}`;
}

/** La primera ficha con espacio, o una nueva. */
export const openFicha = (mazo: string, m: Mazo | undefined): string =>
  m?.fichas.find((f) => f.count < FICHA_SIZE)?.name ?? nextFicha(mazo, m);

// Lógica del editor de parejas inglés → español.

export interface Pair {
  front: string; // inglés
  back: string; // español
  group?: string; // ficha a la que pertenece
}

/** Comparar palabras sin importar mayúsculas ni espacios sobrantes. */
export const wordKey = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Lee un texto pegado, una pareja por línea: "slice = cortar en rebanadas".
 * También acepta tabulador (al copiar dos columnas de una hoja de cálculo).
 */
export function parsePairs(text: string): { pairs: Pair[]; skipped: string[] } {
  const pairs: Pair[] = [];
  const skipped: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^([^=\t]+)[=\t](.+)$/.exec(line);
    const front = m?.[1].trim();
    const back = m?.[2].trim();
    if (front && back) pairs.push({ front, back });
    else skipped.push(line.trim());
  }
  return { pairs, skipped };
}

/** Una palabra ya guardada en el mazo. */
export interface DeckWord {
  id: string;
  front: string;
  deck: string;
}

/**
 * ¿La palabra de esta fila ya está? Mira las demás filas del editor y el resto del mazo.
 * Devuelve la ficha donde está, 'lista' si la escribiste dos veces sin guardar, o null si no se repite.
 */
export function findRepeat(
  row: { key: number; id?: string; front: string },
  rows: { key: number; id?: string; front: string }[],
  words: DeckWord[],
  current: string,
): string | null {
  const k = wordKey(row.front);
  if (!k) return null;
  const same = rows.filter((o) => o.key !== row.key && wordKey(o.front) === k);
  if (same.some((o) => o.id)) return current;
  // Las filas del editor mandan sobre lo guardado (puede que la estés cambiando)
  const editing = new Set(rows.map((o) => o.id));
  const found = words.find((w) => wordKey(w.front) === k && w.id !== row.id && !editing.has(w.id));
  if (found) return found.deck;
  return !row.id && same.some((o) => o.key < row.key) ? 'lista' : null;
}

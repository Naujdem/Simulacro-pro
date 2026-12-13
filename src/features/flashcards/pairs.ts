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

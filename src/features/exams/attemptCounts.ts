// Cuántas veces se ha hecho completo cada simulacro (sin pantalla ni base de datos, para poder probarlo).

export interface AttemptRow {
  exam_id: string | null;
}

/** Cuenta los intentos completos terminados de cada simulacro. Ignora los que no pertenecen a un simulacro. */
export function countByExam(rows: AttemptRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    if (!r.exam_id) continue;
    out[r.exam_id] = (out[r.exam_id] ?? 0) + 1;
  }
  return out;
}

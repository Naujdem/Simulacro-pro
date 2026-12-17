// Historial de intentos de un simulacro (sin pantalla ni base de datos, para poder probarlo).

export interface HistoryAttempt {
  id: string;
  mode: string;
  total: number;
  correct: number;
  score: number | null;
  duration_sec: number | null;
  finished_at: string;
}

/** 'full' = simulacro completo. Todo lo demás con simulacro (repasos, falladas, práctica parcial) cuenta como repaso. */
export const isFull = (a: { mode: string }): boolean => a.mode === 'full';

export function summarize(list: HistoryAttempt[]): { full: number; review: number } {
  const full = list.filter(isFull).length;
  return { full, review: list.length - full };
}

export function modeLabel(mode: string): string {
  if (mode === 'full') return 'Simulacro completo';
  if (mode === 'retry_wrong') return 'Repaso de falladas';
  return 'Repaso / práctica parcial';
}

/** Numera cada intento dentro de su tipo, del más antiguo (1) al más reciente. Completos y repasos se cuentan aparte. */
export function numberAttempts(list: HistoryAttempt[]): Record<string, number> {
  const sorted = [...list].sort((a, b) => a.finished_at.localeCompare(b.finished_at));
  let full = 0;
  let review = 0;
  const out: Record<string, number> = {};
  for (const a of sorted) out[a.id] = isFull(a) ? ++full : ++review;
  return out;
}

export function formatDuration(sec: number | null): string {
  if (sec == null) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

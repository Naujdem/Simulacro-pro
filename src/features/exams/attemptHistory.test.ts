import { describe, expect, it } from 'vitest';
import { formatDuration, modeLabel, numberAttempts, summarize, type HistoryAttempt } from './attemptHistory';

const a = (id: string, mode: string, day: number): HistoryAttempt => ({
  id,
  mode,
  total: 10,
  correct: 7,
  score: 70,
  duration_sec: 90,
  finished_at: `2026-12-${String(day).padStart(2, '0')}T10:00:00Z`,
});

describe('attemptHistory', () => {
  const list = [a('d', 'full', 4), a('c', 'custom', 3), a('b', 'retry_wrong', 2), a('a', 'full', 1)];

  it('cuenta aparte los completos y los repasos', () => {
    expect(summarize(list)).toEqual({ full: 2, review: 2 });
  });
  it('numera cada tipo por separado, del más antiguo al más reciente', () => {
    expect(numberAttempts(list)).toEqual({ a: 1, b: 1, c: 2, d: 2 });
  });
  it('nombra los modos', () => {
    expect(modeLabel('full')).toBe('Simulacro completo');
    expect(modeLabel('retry_wrong')).toBe('Repaso de falladas');
    expect(modeLabel('custom')).toBe('Repaso / práctica parcial');
  });
  it('formatea la duración', () => {
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(null)).toBe('');
  });
  it('lista vacía', () => {
    expect(summarize([])).toEqual({ full: 0, review: 0 });
  });
});

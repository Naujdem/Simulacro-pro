import { describe, expect, it } from 'vitest';
import { countByExam } from './attemptCounts';

describe('countByExam', () => {
  it('cuenta los intentos de cada simulacro', () => {
    expect(countByExam([{ exam_id: 'a' }, { exam_id: 'b' }, { exam_id: 'a' }, { exam_id: 'a' }])).toEqual({ a: 3, b: 1 });
  });
  it('ignora los intentos sin simulacro (Repaso rápido, Sorpresa, Super)', () => {
    expect(countByExam([{ exam_id: null }, { exam_id: 'a' }])).toEqual({ a: 1 });
  });
  it('sin intentos devuelve vacío', () => {
    expect(countByExam([])).toEqual({});
  });
});

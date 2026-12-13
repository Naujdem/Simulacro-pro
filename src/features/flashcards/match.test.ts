import { describe, expect, it } from 'vitest';
import { buildRounds, distance, playablePairs, ROUND_SIZE } from './match';

const pair = (front: string) => ({ front, back: front + '-es' });

describe('juego Unir', () => {
  it('descarta fichas vacías, largas y repetidas', () => {
    const r = playablePairs([pair('lean'), pair('Lean'), { front: 'x', back: ' ' }, { front: 'y'.repeat(81), back: 'y' }]);
    expect(r.map((p) => p.front)).toEqual(['lean']);
  });

  it('mide cuánto se parecen dos palabras', () => {
    expect(distance('blame', 'shame')).toBe(2);
    expect(distance('lean', 'lead')).toBe(1);
  });

  it('usa cada palabra una vez, sin pasarse del tamaño ni dejar rondas de una', () => {
    for (const n of [1, 2, 6, 7, 13, 20]) {
      const rounds = buildRounds(Array.from({ length: n }, (_, i) => pair('w' + i)));
      expect(new Set(rounds.flat().map((p) => p.front)).size).toBe(n);
      expect(rounds.flat()).toHaveLength(n);
      expect(rounds.every((r) => r.length <= ROUND_SIZE && (n === 1 || r.length > 1))).toBe(true);
    }
  });

  it('junta las parecidas en la misma ronda', () => {
    const words = ['lean', 'lead', 'window', 'guitar', 'orange', 'purple', 'kitchen', 'monkey', 'river', 'pencil', 'garden', 'bridge'];
    const rounds = buildRounds(words.map(pair), () => 0.999); // sin mezclar
    expect(rounds[0].map((p) => p.front)).toContain('lead');
  });
});

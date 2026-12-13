import { describe, expect, it } from 'vitest';
import { groupMazos, nextFicha, openFicha } from './fichas';
import { buildRounds } from './match';

const decks = [...Array(6).fill('Confusas::Ficha 1'), 'Confusas::Ficha 2', 'Confusas', 'Inglés::Verbos', null];

describe('fichas de palabras', () => {
  const mazos = groupMazos(decks);

  it('agrupa las fichas dentro de su mazo y no confunde otros submazos', () => {
    expect([...mazos.keys()]).toEqual(['Confusas', 'Inglés::Verbos']);
    expect(mazos.get('Confusas')).toEqual({
      loose: 1,
      fichas: [
        { name: 'Confusas::Ficha 1', count: 6 },
        { name: 'Confusas::Ficha 2', count: 1 },
      ],
    });
  });

  it('propone la primera ficha con espacio y numera las nuevas', () => {
    expect(openFicha('Confusas', mazos.get('Confusas'))).toBe('Confusas::Ficha 2');
    expect(nextFicha('Confusas', mazos.get('Confusas'))).toBe('Confusas::Ficha 3');
    expect(openFicha('Nuevo', undefined)).toBe('Nuevo::Ficha 1');
  });

  it('en Unir cada ficha es su propia ronda', () => {
    const pair = (front: string, group: string) => ({ front, back: front + '-es', group });
    const rounds = buildRounds([pair('blame', 'a'), pair('shame', 'b'), pair('lean', 'a'), pair('lead', 'b')]);
    expect(rounds.map((r) => r.map((p) => p.front).sort())).toEqual(
      expect.arrayContaining([
        ['blame', 'lean'],
        ['lead', 'shame'],
      ]),
    );
    expect(rounds).toHaveLength(2);
  });
});

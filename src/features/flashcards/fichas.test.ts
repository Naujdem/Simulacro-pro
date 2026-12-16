import { describe, expect, it } from 'vitest';
import { fichaName, groupMazos, isFicha, isWordScope, nextFicha, openFicha } from './fichas';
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

  it('en Unir las rondas mezclan palabras de distintas fichas', () => {
    const pair = (front: string, group: string) => ({ front, back: front + '-es', group });
    const words = ['blame', 'shame', 'lean', 'lead', 'window', 'guitar', 'orange', 'purple', 'kitchen', 'monkey', 'river', 'pencil'];
    const rounds = buildRounds(words.map((w, i) => pair(w, i < 6 ? 'a' : 'b')));
    expect(rounds.flat()).toHaveLength(12);
    expect(rounds.some((r) => new Set(r.map((p) => p.group)).size > 1)).toBe(true);
  });
});

describe('fichas con el nombre de su primera palabra', () => {
  const worse = fichaName('Confusas', 'worse', []);

  it('sigue siendo una ficha y no repite nombres', () => {
    expect(isFicha(worse)).toBe(true);
    expect(fichaName('Confusas', 'worse', [worse])).toBe(worse + ' 2');
    expect(isFicha('Inglés::Verbos')).toBe(false);
    expect(nextFicha('Confusas', groupMazos([worse]).get('Confusas'))).toBe('Confusas::Ficha 2');
  });

  it('solo los mazos hechos de fichas se juegan uniendo', () => {
    expect(isWordScope('Confusas', [worse, 'Confusas::Ficha 2', 'Confusas'])).toBe(true);
    expect(isWordScope(worse, [worse])).toBe(true);
    expect(isWordScope('Inglés', ['Inglés::Verbos', 'Inglés::Ficha 1'])).toBe(false);
    expect(isWordScope('Química', ['Química'])).toBe(false);
  });

  it('las fichas de una sola palabra se juntan en la misma ronda', () => {
    const pairs = ['worse', 'worst', 'worth', 'lean', 'lead', 'blame'].map((w) => ({ front: w, back: w + '-es', group: w }));
    expect(buildRounds(pairs).map((r) => r.length)).toEqual([6]);
  });
});

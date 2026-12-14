import { describe, expect, it } from 'vitest';
import { findRepeat, parsePairs, wordKey } from './pairs';

describe('parsePairs', () => {
  it('lee parejas con = o tabulador e ignora líneas vacías', () => {
    const r = parsePairs('slice = cortar en rebanadas\n\nsplit\tdividir, partir\r\n');
    expect(r.pairs).toEqual([
      { front: 'slice', back: 'cortar en rebanadas' },
      { front: 'split', back: 'dividir, partir' },
    ]);
    expect(r.skipped).toEqual([]);
  });

  it('avisa de las líneas incompletas', () => {
    const r = parsePairs('lean\nlead =\n= culpar');
    expect(r.pairs).toEqual([]);
    expect(r.skipped).toEqual(['lean', 'lead =', '= culpar']);
  });

  it('compara palabras sin mayúsculas ni espacios sobrantes', () => {
    expect(wordKey('  Look   Up ')).toBe(wordKey('look up'));
  });
});

describe('findRepeat', () => {
  const words = [{ id: '1', front: 'Slice', deck: 'Confusas::A' }];

  it('avisa si ya está en el mazo, sin importar mayúsculas', () => {
    const row = { key: 2, front: ' slice ' };
    expect(findRepeat(row, [row], words, 'Confusas::B')).toBe('Confusas::A');
  });

  it('una palabra guardada no se cuenta como repetida de sí misma', () => {
    const row = { key: 2, id: '1', front: 'Slice' };
    expect(findRepeat(row, [row], words, 'Confusas::A')).toBeNull();
  });

  it('marca solo la segunda si se escribe dos veces sin guardar', () => {
    const rows = [{ key: 2, front: 'lean' }, { key: 1, front: 'Lean' }];
    expect(findRepeat(rows[0], rows, [], 'x')).toBe('lista');
    expect(findRepeat(rows[1], rows, [], 'x')).toBeNull();
  });
});

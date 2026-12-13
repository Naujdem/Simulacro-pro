import { describe, expect, it } from 'vitest';
import { parsePairs, wordKey } from './pairs';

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

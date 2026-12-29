import { parseVocabCard } from './media';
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

  it('juega cada ficha sola y junta al final las de una sola palabra', () => {
    const of = (group: string, ...words: string[]) => words.map((w) => ({ ...pair(w), group }));
    const rounds = buildRounds([...of('among', 'among', 'between'), ...of('behind', 'behind'), ...of('abroad', 'abroad', 'aboard'), ...of('cheek', 'cheek')]);
    expect(rounds.map((r) => r.map((p) => p.front).sort())).toEqual([
      ['aboard', 'abroad'],
      ['among', 'between'],
      ['behind', 'cheek'],
    ]);
  });

  it('no pierde ni deja sola ninguna palabra con fichas de cualquier tamaño', () => {
    for (const size of [2, 6, 7, 13]) {
      for (const extra of [0, 1]) {
        const words = Array.from({ length: size + extra }, (_, i) => ({ ...pair('w' + i), group: i < size ? 'a' : 'b' }));
        const rounds = buildRounds(words);
        expect(new Set(rounds.flat().map((p) => p.front)).size).toBe(size + extra);
        expect(rounds.every((r) => r.length > 1 && r.length <= ROUND_SIZE)).toBe(true);
      }
    }
  });

  it('junta las parecidas en la misma ronda', () => {
    const words = ['lean', 'lead', 'window', 'guitar', 'orange', 'purple', 'kitchen', 'monkey', 'river', 'pencil', 'garden', 'bridge'];
    const rounds = buildRounds(words.map(pair), () => 0.999); // sin mezclar
    expect(rounds[0].map((p) => p.front)).toContain('lead');
  });
});

describe('fichas de vocabulario importadas', () => {
  const back =
    "agree\n\n[ə'griː]\n\nestar de acuerdo\n\nTo agree is to say yes.→  A: It is good.\n     B: I agree.\n\n    Estar de acuerdo es decir sí. → A: Es bueno. B: De acuerdo.\n\nWord:\n\nMeaning:\n\nExample:";

  it('separa palabra, traducción, frases y sus traducciones', () => {
    expect(parseVocabCard(back)).toMatchObject({
      word: 'agree',
      translation: 'estar de acuerdo',
      definition: 'To agree is to say yes.',
      example: 'A: It is good.\nB: I agree.',
      definitionEs: 'Estar de acuerdo es decir sí.',
    });
    expect(parseVocabCard('una respuesta normal')).toBeNull();
  });

  it('acepta notas sin flecha, sin línea en blanco o sin español', () => {
    const head = 'firm\n\n[fɜːm]\n\nfirme / sólido\n\n';
    const en = 'When something is firm, it is solid but not too hard.';
    const ex = 'The bed is firm.';
    const es = 'Cuando algo es firme, es sólido pero no muy duro.';
    const esEx = 'La cama es firme.';
    for (const tail of [`${en}\n${ex}\n${es}\n${esEx}`, `${en} → ${ex}\n${es} → ${esEx}`, `${en}\n\n${ex}\n\n${es}\n\n${esEx}`]) {
      expect(parseVocabCard(head + tail)).toMatchObject({ definition: en, example: ex, definitionEs: es, exampleEs: esEx });
    }
    expect(parseVocabCard(`${head}${en}\n\n${ex}\n\nWord:`)).toMatchObject({ definition: en, example: ex, definitionEs: '' });
    expect(parseVocabCard(head + en)).toMatchObject({ definition: en, example: '' });
  });

  it('en Unir usa solo la palabra y su traducción', () => {
    expect(playablePairs([{ front: "agree\n\n[ə'griː]\n\nWord:", back }])).toEqual([{ front: 'agree', back: 'estar de acuerdo' }]);
  });
});

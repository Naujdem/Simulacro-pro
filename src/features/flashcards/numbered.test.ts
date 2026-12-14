import { describe, expect, it } from 'vitest';
import type { AnkiCard } from './ankiParser';
import { renderCardHtml } from './ankiParser';
import { joinHints, parseNumberedCard, splitHint } from './media';
import { planRepair, repairedRefs, type SavedAudio } from './repairAudio';

const body = '1. (adj.) Leve, pequeño, suave.\n2. (adj.) Poco importante; insignificante.\n\n"He said he had a slight cold."';

describe('fichas con definiciones numeradas', () => {
  it('junta las definiciones y separa la frase', () => {
    expect(parseNumberedCard(body)).toEqual({
      definitions: ['1. (adj.) Leve, pequeño, suave.', '2. (adj.) Poco importante; insignificante.'],
      example: '"He said he had a slight cold."',
    });
    expect(parseNumberedCard('hola\nmundo')).toBeNull();
  });

  it('conserva la traducción oculta de Anki', () => {
    const model = { name: 'm', type: 0, flds: [], tmpls: [{ name: 'c', ord: 0, qfmt: '{{W}}', afmt: '{{FrontSide}}<hr id=answer>{{D}}{{hint:Traducción}}' }] };
    const out = renderCardHtml(model, 0, { W: 'a', D: 'b', Traducción: 'c' }, { tags: '', deck: 'd' });
    expect(out.hints).toEqual([{ name: 'Traducción', html: 'c' }]);
    expect(splitHint(joinHints(body, [{ name: 'Traducción', text: 'Dijo que…' }]))).toEqual({ body, hint: 'Dijo que…' });
  });

  it('la reparación añade la traducción sin volver a subir audios', async () => {
    const back = joinHints(body, [{ name: 'Traducción', text: 'Dijo que…' }]);
    const source = { front: 'slight', back, frontAudios: ['w.mp3'], backAudios: ['e.mp3'] } as AnkiCard;
    const card: SavedAudio = { id: '1', front: 'slight', back: body, audio_ref: 'gd:w', back_audio_ref: 'gd:e' };
    const { repairs } = planRepair([card], [source]);
    expect(await repairedRefs(repairs[0], async () => { throw new Error('no debía subir'); })).toEqual({ back });
    expect(planRepair([{ ...card, back }], [source]).repairs).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import type { AnkiCard } from './ankiParser';
import { planRepair, repairedRefs, type SavedAudio } from './repairAudio';

const source = { front: 'worse', back: 'peor\n\nWord:', frontAudios: ['w.mp3'], backAudios: ['m.mp3', 'e.mp3'] } as AnkiCard;
const card: SavedAudio = { id: '1', front: 'worse', back: 'peor\n\nWord:', audio_ref: 'gd:w', back_audio_ref: 'gd:w' };

describe('reparar audios', () => {
  it('detecta el audio repetido y conserva el de la palabra', async () => {
    const { matched, repairs } = planRepair([card], [source]);
    expect([matched, repairs.length]).toEqual([1, 1]);
    const uploaded: string[] = [];
    const refs = await repairedRefs(repairs[0], async (n) => (uploaded.push(n), `gd:${n}`));
    expect(refs).toEqual({ audio_ref: 'gd:w', back_audio_ref: 'gd:m.mp3\ngd:e.mp3' });
    expect(uploaded).toEqual(['m.mp3', 'e.mp3']);
  });

  it('no toca las que ya están bien ni las de otro texto', () => {
    const ok = { ...card, back_audio_ref: 'gd:m\ngd:e' };
    const other = { ...card, id: '2', back: 'peor' };
    expect(planRepair([ok, other], [source])).toEqual({ matched: 1, repairs: [] });
  });
});

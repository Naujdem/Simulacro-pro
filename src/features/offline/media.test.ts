import { describe, expect, it } from 'vitest';
import { matchMedia } from './media';
import { isNetworkError } from './snapshot';

const anki = {
  front: 'agree',
  back: 'estar de acuerdo',
  frontImage: null,
  backImage: 'a.jpg',
  frontAudios: ['w.mp3'],
  backAudios: ['m.mp3', 'e.mp3'],
} as never;

describe('audios sin internet', () => {
  it('toma del .apkg los archivos de cada ficha, en orden', () => {
    const saved = { front: 'agree', back: 'estar de acuerdo', audio_ref: 'gd:1', back_audio_ref: 'gd:2\ngd:3', back_imagen_ref: 'gd:4' };
    expect([...matchMedia([saved as never], [anki])]).toEqual([['gd:4', 'a.jpg'], ['gd:1', 'w.mp3'], ['gd:2', 'm.mp3'], ['gd:3', 'e.mp3']]);
  });

  it('no adivina si faltan audios ni empareja fichas distintas', () => {
    expect([...matchMedia([{ front: 'agree', back: 'estar de acuerdo', back_audio_ref: 'gd:2' } as never], [anki])]).toEqual([]);
    expect(matchMedia([{ front: 'agree', back: 'otra', audio_ref: 'gd:1' } as never], [anki]).size).toBe(0);
  });

  it('distingue la falta de internet de otros errores', () => {
    expect(isNetworkError({ message: 'TypeError: Failed to fetch' })).toBe(true);
    expect(isNetworkError({ message: 'permission denied' })).toBe(false);
  });
});

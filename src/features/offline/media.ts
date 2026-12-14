// Audios e imágenes guardados en el dispositivo, sacados de un .apkg o descargados de Drive.
import type { AnkiCard } from '@/features/flashcards/ankiParser';
import { splitHint, splitRefs } from '@/features/flashcards/media';
import { dbKeys, dbPut } from './db';
import type { FullCard } from './snapshot';

export const saveMedia = (ref: string, blob: Blob) => dbPut('media', ref, blob);

/** Archivos de Drive que usan estas fichas. */
export function cardRefs(cards: FullCard[]): string[] {
  const refs = cards.flatMap((c) => [c.imagen_ref, c.back_imagen_ref, ...splitRefs(c.audio_ref), ...splitRefs(c.back_audio_ref)]);
  return [...new Set(refs.filter((r): r is string => !!r && r.startsWith('gd:')))];
}

export async function missingRefs(cards: FullCard[]): Promise<string[]> {
  const have = new Set(await dbKeys('media'));
  return cardRefs(cards).filter((r) => !have.has(r));
}

const key = (front: string, back: string) => `${front.trim()}\x1f${(back ?? '').trim()}`;

/**
 * Empareja las fichas guardadas con las del .apkg (mismo frente y reverso) y dice qué archivo del mazo
 * corresponde a cada referencia de Drive. Si no cuadra la cantidad de audios, no se adivina.
 */
export function matchMedia(saved: FullCard[], anki: AnkiCard[]): Map<string, string> {
  const byText = new Map(anki.map((c) => [key(c.front, splitHint(c.back).body), c]));
  const out = new Map<string, string>();
  for (const card of saved) {
    const source = byText.get(key(card.front, splitHint(card.back ?? '').body));
    if (!source) continue;
    const pairs: [string[], (string | null)[]][] = [
      [splitRefs(card.imagen_ref), [source.frontImage].filter(Boolean)],
      [splitRefs(card.back_imagen_ref), [source.backImage].filter(Boolean)],
      [splitRefs(card.audio_ref), source.frontAudios],
      [splitRefs(card.back_audio_ref), source.backAudios],
    ];
    for (const [refs, names] of pairs) {
      if (refs.length !== names.length) continue;
      refs.forEach((ref, i) => ref.startsWith('gd:') && out.set(ref, names[i]!));
    }
  }
  return out;
}

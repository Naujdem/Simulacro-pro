// Repara los audios de mazos importados cuando la app solo guardaba un audio por lado: quedaba el de la
// palabra repetido y faltaban los de significado y ejemplo. También añade la traducción oculta que no se
// importaba. No toca el progreso.
import type { AnkiCard } from './ankiParser';
import { joinRefs, splitHint, splitRefs } from './media';

export interface SavedAudio {
  id: string;
  front: string;
  back: string | null;
  audio_ref: string | null;
  back_audio_ref: string | null;
}

export interface Repair {
  card: SavedAudio;
  source: AnkiCard;
}

const key = (front: string, back: string | null) => `${front}\x1f${back ?? ''}`.replace(/[^\S\x1f]+/g, ' ').trim();

export const needsText = (card: SavedAudio, source: AnkiCard) => !!splitHint(source.back).hint && !splitHint(card.back ?? '').hint;

const needsAudio = (card: SavedAudio, source: AnkiCard) => {
  const front = splitRefs(card.audio_ref);
  const back = splitRefs(card.back_audio_ref);
  return (
    front.length < source.frontAudios.length || back.length < source.backAudios.length || back.some((r) => front.includes(r))
  );
};

/** Empareja por el texto (frente y reverso) y separa las fichas a las que les faltan audios. */
export function planRepair(saved: SavedAudio[], anki: AnkiCard[]): { matched: number; repairs: Repair[] } {
  const byText = new Map(anki.map((c) => [key(c.front, splitHint(c.back).body), c]));
  const repairs: Repair[] = [];
  let matched = 0;
  for (const card of saved) {
    const source = byText.get(key(card.front, splitHint(card.back ?? '').body));
    if (!source) continue;
    matched++;
    if (needsAudio(card, source) || needsText(card, source)) repairs.push({ card, source });
  }
  return { matched, repairs };
}

/**
 * Nuevas referencias de una ficha. `upload` sube un archivo del mazo y devuelve su referencia.
 * El audio de la palabra que ya estaba guardado se reutiliza.
 */
export async function repairedRefs(
  { card, source }: Repair,
  upload: (name: string) => Promise<string>,
): Promise<{ back?: string; audio_ref?: string | null; back_audio_ref?: string | null }> {
  const text = needsText(card, source) ? { back: source.back } : {};
  if (!needsAudio(card, source)) return text;
  const front = splitRefs(card.audio_ref);
  const keep = front.length === source.frontAudios.length;
  const refs = (names: string[]) => Promise.all(names.map((n) => (/^https?:\/\//i.test(n) ? n : upload(n))));
  return {
    ...text,
    audio_ref: joinRefs(keep ? front : await refs(source.frontAudios)),
    back_audio_ref: joinRefs(await refs(source.backAudios)),
  };
}

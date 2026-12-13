// Copia de las fichas en el dispositivo y cola de calificaciones hechas sin internet.
import { supabase } from '@/lib/supabase';
import { isMissingColumn } from '@/features/flashcards/columns';
import type { DeckSettings, StatRow } from '@/features/flashcards/decks';
import type { StudyCard } from '@/features/flashcards/types';
import { dbAll, dbDelete, dbGet, dbPut } from './db';

export type FullCard = StudyCard & Pick<StatRow, 'deck' | 'due_at' | 'introduced_at' | 'last_reviewed_at'>;

export interface Snapshot {
  cards: FullCard[];
  settings: [string, DeckSettings][];
  savedAt: string;
}

export interface Pending {
  id: string;
  payload: Record<string, unknown> & { last_reviewed_at: string };
}

export const isNetworkError = (e: unknown): boolean =>
  /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String((e as { message?: string })?.message ?? e));

/** Intenta con internet; si no hay, usa la copia del dispositivo. */
export async function orLocal<T>(remote: () => Promise<T>, local: (s: Snapshot) => T): Promise<T> {
  const fallback = async (error: unknown) => {
    const s = await loadSnapshot().catch(() => undefined);
    if (!s) throw error;
    return local(s);
  };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return fallback(new Error('Failed to fetch'));
  try {
    return await remote();
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    return fallback(e);
  }
}

async function userId(): Promise<string> {
  // El último usuario que entró; preguntarle a Supabase sin internet puede tardar medio minuto
  const known = localStorage.getItem('simulapro:user');
  if (known) return known;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? '';
}

export async function loadSnapshot(): Promise<Snapshot | undefined> {
  return dbGet<Snapshot>('data', `snapshot:${await userId()}`);
}

/** Aplica una calificación a la copia del dispositivo. */
export async function patchCard(id: string, payload: Record<string, unknown>): Promise<void> {
  const s = await loadSnapshot();
  if (!s) return;
  s.cards = s.cards.map((c) => (c.id === id ? { ...c, ...payload } : c));
  await dbPut('data', `snapshot:${await userId()}`, s);
}

export const queueReview = async (p: Pending) => dbPut('pending', `${await userId()}:${p.id}`, p);

/** Sube las calificaciones pendientes. No pisa un repaso más reciente hecho en otro dispositivo. */
export async function flushPending(): Promise<number> {
  const user = await userId();
  let sent = 0;
  for (const p of await dbAll<Pending>('pending')) {
    const { error } = await supabase
      .from('flashcards')
      .update(p.payload)
      .eq('id', p.id)
      .or(`last_reviewed_at.is.null,last_reviewed_at.lt."${p.payload.last_reviewed_at}"`);
    if (error) break; // sigue en la cola para el próximo intento
    await dbDelete('pending', `${user}:${p.id}`);
    sent++;
  }
  return sent;
}

const COLS =
  'id,front,back,created_at,review_count,ease_factor,interval_days,repetitions,due_at,last_reviewed_at,imagen_ref,audio_ref,back_imagen_ref,back_audio_ref,deck';

/** Sube lo pendiente y guarda una copia fresca de todas las fichas. */
export async function refreshSnapshot(): Promise<Snapshot> {
  await flushPending();
  let cols = `${COLS},introduced_at`;
  const cards: FullCard[] = [];
  for (let from = 0; ; from += 1000) {
    const run = () => supabase.from('flashcards').select(cols).order('created_at', { ascending: false }).order('id').range(from, from + 999);
    let res = await run();
    if (res.error && isMissingColumn(res.error) && cols !== COLS) {
      cols = COLS;
      res = await run();
    }
    if (res.error) throw res.error;
    const page = (res.data ?? []) as unknown as FullCard[];
    cards.push(...page);
    if (page.length < 1000) break;
  }
  const decks = await supabase.from('flashcard_decks').select('name,new_per_day,max_reviews_per_day');
  if (decks.error && !isMissingColumn(decks.error)) throw decks.error;
  const snapshot: Snapshot = {
    cards,
    settings: (decks.data ?? []).map((d) => [d.name as string, { new_per_day: d.new_per_day, max_reviews_per_day: d.max_reviews_per_day }]),
    savedAt: new Date().toISOString(),
  };
  // Lo que aún no se pudo subir manda sobre lo que dice el servidor
  const waiting = new Map((await dbAll<Pending>('pending')).map((p) => [p.id, p.payload]));
  snapshot.cards = cards.map((c) => ({ ...c, ...waiting.get(c.id) }));
  await dbPut('data', `snapshot:${await userId()}`, snapshot);
  return snapshot;
}

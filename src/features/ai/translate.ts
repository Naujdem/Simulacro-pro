import { supabase } from '@/lib/supabase';
import { normalizeWord } from '@/lib/readingWords';

/** IA que traduce: OpenRouter (por defecto) o Gemini (alternativa si OpenRouter no funciona o no tiene saldo). */
export type AiProvider = 'openrouter' | 'gemini';
export const PROVIDER_NAMES: Record<AiProvider, string> = { openrouter: 'OpenRouter', gemini: 'Gemini' };
const KEY = 'simulapro:translate-provider';

/** La elección se recuerda en este dispositivo. */
export function getProvider(): AiProvider {
  try {
    return localStorage.getItem(KEY) === 'gemini' ? 'gemini' : 'openrouter';
  } catch {
    return 'openrouter';
  }
}
export function setProvider(p: AiProvider): void {
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* sin almacenamiento: la elección vale solo mientras la ventana está abierta */
  }
}

// Traducciones pedidas en esta sesión (también las que van en camino): tocar la misma palabra en la misma frase
// con la misma IA no vuelve a gastar solicitudes.
const cache = new Map<string, Promise<Translation>>();

/**
 * Traducción y la IA que la dio (puede ser la otra si la elegida falló).
 * Si la palabra estaba en español, `text` no es una traducción sino su definición y `lang` es 'es'.
 */
export interface Translation {
  text: string;
  provider: AiProvider;
  /** Idioma de la palabra tocada. 'en' si la función no lo dice (versión antigua de ia-traducir). */
  lang: 'en' | 'es';
}

interface Reply {
  ok: boolean;
  traduccion?: string;
  idioma?: string;
  proveedor?: AiProvider;
  mensaje?: string;
}

async function ask(word: string, sentence: string, provider: AiProvider): Promise<Translation> {
  const { data, error } = await supabase.functions.invoke('ia-traducir', { body: { palabra: word, frase: sentence, proveedor: provider } });
  if (error) throw new Error('No se pudo contactar la función ia-traducir. Revisa que esté desplegada en Supabase.');
  const r = data as Reply | null;
  if (!r) throw new Error('La función no devolvió nada.');
  if (!r.ok || !r.traduccion) throw new Error(r.mensaje ?? 'No se pudo traducir.');
  return { text: r.traduccion, provider: r.proveedor ?? provider, lang: r.idioma === 'es' ? 'es' : 'en' };
}

/**
 * Traduce una palabra en inglés al español con la IA elegida (función ia-traducir), usando su frase como contexto.
 * Si la palabra ya está en español, la IA devuelve en cambio su definición (`lang: 'es'`).
 */
export function translateWord(word: string, sentence: string, provider: AiProvider = 'openrouter'): Promise<Translation> {
  const key = `${provider}|${normalizeWord(word)}|${sentence}`;
  let p = cache.get(key);
  if (!p) {
    p = ask(word, sentence, provider);
    cache.set(key, p);
    p.catch(() => cache.delete(key)); // un fallo no se guarda: al volver a tocar se reintenta
  }
  return p;
}

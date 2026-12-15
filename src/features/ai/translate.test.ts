import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));

import { translateWord } from './translate';

describe('translateWord', () => {
  beforeEach(() => invoke.mockReset());

  it('palabra en inglés: devuelve la traducción con lang "en"', async () => {
    invoke.mockResolvedValue({ data: { ok: true, traduccion: 'biblioteca', idioma: 'en', proveedor: 'openrouter' }, error: null });
    const t = await translateWord('library', 'I went to the library.', 'openrouter');
    expect(t).toEqual({ text: 'biblioteca', provider: 'openrouter', lang: 'en' });
  });

  it('palabra en español: devuelve la definición con lang "es"', async () => {
    invoke.mockResolvedValue({ data: { ok: true, traduccion: '(sustantivo) Lugar donde se guardan libros.', idioma: 'es', proveedor: 'gemini' }, error: null });
    const t = await translateWord('biblioteca', 'Fui a la biblioteca.', 'gemini');
    expect(t.lang).toBe('es');
    expect(t.text).toContain('libros');
  });

  it('función antigua sin "idioma": se trata como inglés', async () => {
    invoke.mockResolvedValue({ data: { ok: true, traduccion: 'casa', proveedor: 'openrouter' }, error: null });
    const t = await translateWord('house', 'A big house.', 'openrouter');
    expect(t.lang).toBe('en');
  });
});

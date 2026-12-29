// Una ficha puede tener varios audios por lado (p. ej. palabra, definición y ejemplo).
// Se guardan en la misma columna (audio_ref / back_audio_ref) separados por saltos de línea,
// así no hace falta cambiar la base de datos y las fichas viejas (con un solo audio) siguen igual.

const SEP = '\n';

/** "gd:a\ngd:b" → ["gd:a", "gd:b"]. Acepta null y fichas con un solo audio. */
export function splitRefs(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(SEP)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** ["gd:a", null, "gd:b"] → "gd:a\ngd:b" (o null si no queda ninguno). Quita repetidos. */
export function joinRefs(refs: (string | null | undefined)[]): string | null {
  const clean = [...new Set(refs.filter((r): r is string => !!r && !!r.trim()).map((r) => r.trim()))];
  return clean.length ? clean.join(SEP) : null;
}

/* ───────────── Texto de la ficha ───────────── */

export type LineKind = 'title' | 'phonetic' | 'short' | 'long' | 'example';

export interface CardLine {
  kind: LineKind;
  text: string;
}

// Etiquetas de plantilla que quedaron sin contenido: "Word:", "Meaning:", "Ejemplo:"…
const EMPTY_LABEL_RE = /^[\p{L}\s]{1,25}:$/u;
// Pronunciación: [əˈprəʊtʃ] o /əˈprəʊtʃ/
const PHONETIC_RE = /^(\[[^\]]+\]|\/[^/]+\/)$/;

/**
 * Convierte el texto plano del reverso en líneas con un tipo, para darles estilos distintos:
 * la primera línea corta es el título, la pronunciación va aparte, y "definición → ejemplo"
 * se separa en dos líneas.
 */
export function formatCardText(text: string): CardLine[] {
  const raw = text
    .split('\n')
    .flatMap((line) => {
      // "To approach something means… → The boy approached his school."
      const parts = line.split(/\s*→\s*/);
      return parts.map((p, i) => ({ text: p.trim(), example: i > 0 }));
    })
    .filter((l) => l.text && !EMPTY_LABEL_RE.test(l.text));

  const out: CardLine[] = [];
  raw.forEach((l, i) => {
    let kind: LineKind;
    if (l.example) kind = 'example';
    else if (PHONETIC_RE.test(l.text)) kind = 'phonetic';
    else if (i === 0 && l.text.length <= 40) kind = 'title';
    else if (l.text.length <= 40) kind = 'short';
    else kind = 'long';
    out.push({ kind, text: l.text });
  });
  return out;
}

/* ───────────── Fichas de vocabulario (mazos tipo "4000 Essential English Words") ───────────── */

export interface VocabCard {
  word: string;
  phonetic: string;
  translation: string;
  definition: string;
  example: string;
  definitionEs: string;
  exampleEs: string;
}

// Pronunciación: [a], /a/, "[a], [b]" o "UK /a/ US /b/"
const SOUNDS_RE = /^(?:(?:noun|verb)\s+)?(?:U[KS][\s\u200b]*)?[[/].*[\]/]$/;

/**
 * Reconoce un reverso con palabra, pronunciación, traducción, "definición → ejemplo" en inglés y lo mismo
 * en español. Se lee del texto ya guardado, así sirve para fichas importadas sin volver a importarlas.
 * Devuelve null si la ficha no tiene esa forma.
 */
export function parseVocabCard(back: string): VocabCard | null {
  const lines = back.split('\n').map((l) => l.trim());
  // Lo que venga desde "Word:" es la fila de audios de la plantilla
  const labels = lines.indexOf('Word:');
  if (labels >= 0) lines.length = labels;
  while (lines.length && !lines.at(-1)) lines.pop();

  const at = lines.findIndex((l) => SOUNDS_RE.test(l));
  if (at < 1) return null;
  const word = lines.slice(0, at).filter(Boolean).join(' ');
  let last = at; // algunas traen una línea para el sustantivo y otra para el verbo
  while (SOUNDS_RE.test(lines[last + 1] ?? '')) last++;
  const rest = lines.slice(last + 1).join('\n').trim();
  const end = rest.indexOf('\n');
  if (end < 0) return null;

  const card = {
    word,
    phonetic: lines.slice(at, last + 1).join('\n'),
    translation: rest.slice(0, end).trim(),
    ...splitSentences(rest.slice(end + 1).trim()),
  };
  // El ejemplo y el español pueden faltar; lo demás no
  return card.word && card.translation && card.definition ? card : null;
}

// Palabras muy frecuentes en español que no existen en inglés, y letras propias del español
const SPANISH_RE = /[áéíóúñ¿¡]|(?<!\p{L})(el|la|los|las|un|una|es|está|que|de|del|cuando|algo|alguien|se|por|para|con|su|si)(?!\p{L})/giu;
const ENGLISH_RE = /(?<!\p{L})(the|is|are|to|of|you|he|she|it|they|and|when|something|someone|his|her|was)(?!\p{L})/giu;

const looksSpanish = (line: string) => (line.match(SPANISH_RE)?.length ?? 0) > (line.match(ENGLISH_RE)?.length ?? 0);

/**
 * Separa "definición, ejemplo" en inglés de lo mismo en español. No todas las notas traen la flecha "→"
 * ni la línea en blanco antes del español, así que el idioma se reconoce línea por línea.
 */
function splitSentences(body: string) {
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
  const found = lines.findIndex((l, i) => i > 0 && looksSpanish(l));
  const cut = found < 0 ? lines.length : found;
  const pair = (part: string[]): [string, string] => {
    const text = part.join('\n');
    const pieces = (text.includes('→') ? text.split('→') : part).map((p) => p.trim()).filter(Boolean);
    return [pieces[0] ?? '', pieces.slice(1).join('\n')];
  };
  const [definition, example] = pair(lines.slice(0, cut));
  const [definitionEs, exampleEs] = pair(lines.slice(cut));
  return { definition, example, definitionEs, exampleEs };
}

/* ───────────── Traducción oculta ({{hint:…}} de Anki) ───────────── */

// Se guarda al final del reverso, detrás de una línea "▸ Nombre del campo".
const HINT_RE = /(?:^|\n)▸ [^\n]*(?=\n|$)/;

export function joinHints(body: string, hints: { name: string; text: string }[]): string {
  return [body, ...hints.map((h) => `▸ ${h.name}\n${h.text}`)].filter(Boolean).join('\n\n');
}

export function splitHint(back: string): { body: string; hint: string } {
  const m = HINT_RE.exec(back);
  if (!m) return { body: back, hint: '' };
  return {
    body: back.slice(0, m.index).trimEnd(),
    hint: back.slice(m.index).replace(/^▸ [^\n]*$/gm, '').replace(/\n{2,}/g, '\n').trim(),
  };
}

/* ───────────── Definiciones numeradas + frase de ejemplo ───────────── */

export interface NumberedCard {
  definitions: string[];
  example: string;
}

/** "1. (adj.) Leve…", "2. (adj.) Poco importante…" y una frase entre comillas. Null si no tiene esa forma. */
export function parseNumberedCard(body: string): NumberedCard | null {
  const lines = formatCardText(body).map((l) => l.text);
  if (!/^\d+[.)]\s/.test(lines[0] ?? '')) return null;
  const at = lines.findIndex((l) => /^["“«]/.test(l));
  if (at < 1) return null;
  const definitions: string[] = [];
  for (const line of lines.slice(0, at)) {
    if (/^\d+[.)]\s/.test(line)) definitions.push(line);
    else definitions[definitions.length - 1] += ` ${line}`;
  }
  return { definitions, example: lines.slice(at).join('\n') };
}

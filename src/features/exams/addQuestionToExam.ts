import { supabase } from '@/lib/supabase';
import type { Question } from '@/lib/grading';

type Stored = Pick<Question, 'type' | 'prompt' | 'options' | 'answer' | 'imagen_url' | 'section'> & { position: number };

// Dos preguntas son "la misma" si coinciden el enunciado, la imagen y las opciones (en cualquier orden)
const fingerprint = (q: Pick<Question, 'type' | 'prompt' | 'options' | 'answer' | 'imagen_url'>): string =>
  JSON.stringify([
    q.type,
    q.prompt.trim(),
    q.imagen_url ?? '',
    (q.options ?? []).map((o) => `${o.text ?? ''}|${o.imagen_url ?? ''}`).sort(),
    // Sin opciones (verdadero/falso, respuesta escrita…) la respuesta es lo que las distingue
    q.options?.length ? '' : JSON.stringify(q.answer),
  ]);

/** Copia el texto de lectura al simulacro de destino (o reutiliza el que ya tenga igual). Devuelve su id. */
async function copyReading(readingId: string, examId: string, userId: string): Promise<string | null> {
  const { data: source, error: e1 } = await supabase.from('reading_texts').select('title,body,section').eq('id', readingId).maybeSingle();
  if (e1) throw e1;
  if (!source) return null;
  const { data: there, error: e2 } = await supabase.from('reading_texts').select('id,title,body,position').eq('exam_id', examId);
  if (e2) throw e2;
  const list = (there ?? []) as { id: string; title: string; body: string; position: number }[];
  const same = list.find((r) => r.title === source.title && r.body === source.body);
  if (same) return same.id;
  const position = list.reduce((max, r) => Math.max(max, r.position + 1), 0);
  const { data: made, error: e3 } = await supabase
    .from('reading_texts')
    .insert({ user_id: userId, exam_id: examId, position, title: source.title, body: source.body, section: source.section })
    .select('id')
    .single();
  if (e3) throw e3;
  return made.id as string;
}

/**
 * Agrega una COPIA de la pregunta al final de un simulacro que ya existe. La original no se toca.
 * Si el simulacro ya la tiene, no la repite y devuelve 'repetida'.
 */
export const addQuestionToExam = async (question: Question, examId: string): Promise<'agregada' | 'repetida'> => {
  const { data: u } = await supabase.auth.getUser();
  const userId = u.user!.id;

  const { data, error } = await supabase
    .from('questions')
    .select('type,prompt,options,answer,imagen_url,section,position')
    .eq('exam_id', examId)
    .order('position');
  if (error) throw error;
  const there = (data ?? []) as Stored[];
  if (there.some((q) => fingerprint(q) === fingerprint(question))) return 'repetida';

  // Secciones: nunca se crea una nueva en el destino. Si usa secciones, va en la suya (si existe allí) o en la última.
  const sections = there.map((q) => q.section).filter((s): s is string => !!s);
  const section = question.section && sections.includes(question.section) ? question.section : (there[there.length - 1]?.section ?? null);

  const reading_id = question.reading_id ? await copyReading(question.reading_id, examId, userId) : null;

  const { error: e1 } = await supabase.from('questions').insert({
    exam_id: examId,
    user_id: userId,
    position: there.reduce((max, q) => Math.max(max, q.position + 1), 0),
    type: question.type,
    prompt: question.prompt,
    options: question.options,
    answer: question.answer,
    explanation: question.explanation ?? null,
    imagen_url: question.imagen_url ?? null,
    section,
    reading_id,
  });
  if (e1) throw e1;

  const { error: e2 } = await supabase
    .from('exams')
    .update({ question_count: there.length + 1, updated_at: new Date().toISOString() })
    .eq('id', examId);
  if (e2) throw e2;
  return 'agregada';
};

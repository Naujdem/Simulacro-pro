import { supabase } from '@/lib/supabase';
import type { QType } from '@/lib/importParser';
import type { Question, QuestionOption } from '@/lib/grading';

export interface Exam {
  id: string;
  title: string;
  description: string | null;
  subject: string | null;
  question_count: number;
  folder_id: string | null;
  /** Orden dentro de su biblioteca (lo pone el importador JSON); null = sin orden. */
  position?: number | null;
  /** Examen cronometrado: tiempo límite en minutos (null = sin límite). */
  time_limit_min?: number | null;
  /** Dificultad que tú le diste, en estrellas de 1 a 5 (null = sin calificar). */
  difficulty?: number | null;
  created_at: string;
}

/** Guarda (o quita, con null) la dificultad en estrellas de un simulacro. */
export const setExamDifficulty = async (examId: string, stars: number | null): Promise<void> => {
  if (stars !== null && (!Number.isInteger(stars) || stars < 1 || stars > 5)) throw new Error('La dificultad va de 1 a 5 estrellas.');
  const { error } = await supabase.from('exams').update({ difficulty: stars }).eq('id', examId);
  if (error) throw error;
};

export interface Folder {
  id: string;
  name: string;
  description?: string | null;
  color: string | null;
  /** Biblioteca madre (null = biblioteca de primer nivel). La columna ya existe en la tabla `folders`. */
  parent_id?: string | null;
  created_at: string;
}

export const FOLDER_COLORS = ['#0ea5e9', '#22c55e', '#f97316', '#a855f7', '#ef4444', '#eab308', '#14b8a6', '#ec4899'];

export interface Profile {
  display_name: string | null;
  xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  last_study_date: string | null;
}

export const fetchExams = async (): Promise<Exam[]> => {
  const { data, error } = await supabase.from('exams').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as Exam[];
};

export interface Reading {
  id: string;
  title: string;
  body: string;
}

// Textos de lectura de las preguntas que se van a practicar (si falta la tabla, se practica sin el texto)
export const fetchReadings = async (ids: string[]): Promise<Record<string, Reading>> => {
  const out: Record<string, Reading> = {};
  for (let i = 0; i < ids.length; i += 80) {
    const { data, error } = await supabase.from('reading_texts').select('id,title,body').in('id', ids.slice(i, i + 80));
    if (error) throw error;
    for (const r of (data ?? []) as Reading[]) out[r.id] = r;
  }
  return out;
};

export const fetchProfile = async (): Promise<Profile> => {
  const { data, error } = await supabase.from('profiles').select('*').single();
  if (error) throw error;
  return data as Profile;
};

export const fetchBestScores = async (): Promise<Record<string, number>> => {
  // Solo cuentan los intentos completos: repetir falladas o practicar una sola pregunta no debe inflar el "mejor %"
  const { data } = await supabase
    .from('attempts')
    .select('exam_id,score')
    .eq('mode', 'full')
    .not('finished_at', 'is', null);
  const best: Record<string, number> = {};
  for (const a of data ?? []) best[a.exam_id] = Math.max(best[a.exam_id] ?? 0, Number(a.score));
  return best;
};

/** Último intento completo (modo 'full' terminado) de cada simulacro: sirve para el indicador de estado. */
export const fetchLastFinished = async (): Promise<Record<string, { total: number; correct: number }>> => {
  const { data } = await supabase
    .from('attempts')
    .select('exam_id,total,correct,finished_at')
    .eq('mode', 'full')
    .not('finished_at', 'is', null)
    .order('finished_at', { ascending: false });
  const last: Record<string, { total: number; correct: number }> = {};
  // Vienen del más reciente al más antiguo: nos quedamos con el primero de cada simulacro
  for (const a of data ?? []) {
    if (!(a.exam_id in last)) last[a.exam_id] = { total: Number(a.total), correct: Number(a.correct) };
  }
  return last;
};

export const fetchFolders = async (): Promise<Folder[]> => {
  const { data, error } = await supabase.from('folders').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as Folder[];
};

export const fetchFolder = async (id: string): Promise<Folder> => {
  const { data, error } = await supabase.from('folders').select('*').eq('id', id).single();
  if (error) throw error;
  return data as Folder;
};

export const createFolder = async (name: string, color: string, parentId: string | null = null): Promise<Folder> => {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('folders')
    .insert({ user_id: u.user!.id, name: name.trim(), color, parent_id: parentId })
    .select('*')
    .single();
  if (error) throw error;
  return data as Folder;
};

/** Cadena de bibliotecas desde la de primer nivel hasta `id` (incluida). Corta si hubiera un ciclo. */
export const folderChain = (folders: Folder[], id: string | null | undefined): Folder[] => {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: Folder[] = [];
  const seen = new Set<string>();
  let cur = id ? byId.get(id) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return chain;
};

/** "Química › Orgánica › Alcanos" */
export const folderPath = (folders: Folder[], id: string | null | undefined): string =>
  folderChain(folders, id)
    .map((f) => f.name)
    .join(' › ');

/** Ids de una biblioteca y de todas sus subbibliotecas (a cualquier nivel). */
export const folderTreeIds = (folders: Folder[], id: string): Set<string> => {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
    }
  }
  return out;
};

export const assignExamToFolder = async (examId: string, folderId: string | null): Promise<void> => {
  const { error } = await supabase.from('exams').update({ folder_id: folderId }).eq('id', examId);
  if (error) throw error;
};

export const moveFolder = async (folderId: string, newParentId: string | null): Promise<void> => {
  const { error } = await supabase.from('folders').update({ parent_id: newParentId }).eq('id', folderId);
  if (error) throw error;
};

/**
 * Elimina una biblioteca. Sus subbibliotecas se borran en cascada (parent_id on delete cascade).
 * Por defecto los simulacros que contenían se conservan y pasan a "Sin biblioteca"
 * (folder_id on delete set null); con `deleteExams` se eliminan también, junto con los de sus subbibliotecas.
 */
export const deleteFolder = async (folderId: string, folders: Folder[], deleteExams = false): Promise<void> => {
  if (deleteExams) {
    const ids = [...folderTreeIds(folders, folderId)];
    const { error: e1 } = await supabase.from('exams').delete().in('folder_id', ids);
    if (e1) throw e1;
  }
  const { error } = await supabase.from('folders').delete().eq('id', folderId);
  if (error) throw error;
};

export type QuestionTag = 'mal' | 'ok' | 'bien' | 'excelente';

export const saveQuestionTag = async (questionId: string, examId: string, tag: QuestionTag): Promise<void> => {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('question_tags').upsert(
    {
      user_id: u.user!.id,
      question_id: questionId,
      exam_id: examId,
      tag,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,question_id' },
  );
  if (error) throw error;
};

/**
 * Crea un simulacro NUEVO con una copia de estas preguntas (por ejemplo, las que fallaste).
 * Copia también los textos de lectura, para que el simulacro nuevo no dependa del original.
 * Devuelve el id del simulacro creado. Si algo falla a medias, no deja un simulacro vacío.
 */
export const createExamFromQuestions = async (opts: {
  title: string;
  questions: Question[];
  subject?: string | null;
  description?: string | null;
  folderId?: string | null;
}): Promise<string> => {
  const title = opts.title.trim();
  if (!title) throw new Error('Escribe un nombre para el simulacro.');
  if (!opts.questions.length) throw new Error('No hay preguntas para guardar.');

  const { data: u } = await supabase.auth.getUser();
  const userId = u.user!.id;

  const { data: exam, error: e1 } = await supabase
    .from('exams')
    .insert({
      user_id: userId,
      title,
      subject: opts.subject ?? null,
      description: opts.description ?? null,
      folder_id: opts.folderId ?? null,
      question_count: opts.questions.length,
    })
    .select('id')
    .single();
  if (e1) throw e1;

  try {
    // 1) Copiar los textos de lectura que usan estas preguntas
    const oldReadingIds = [...new Set(opts.questions.map((q) => q.reading_id).filter((x): x is string => !!x))];
    const readingMap = new Map<string, string>();
    if (oldReadingIds.length) {
      const olds: { id: string; title: string; body: string; section: string | null; position: number }[] = [];
      for (let i = 0; i < oldReadingIds.length; i += 80) {
        const { data, error } = await supabase
          .from('reading_texts')
          .select('id,title,body,section,position')
          .in('id', oldReadingIds.slice(i, i + 80));
        if (error) throw error;
        olds.push(...((data ?? []) as typeof olds));
      }
      olds.sort((a, b) => a.position - b.position);
      const { data: made, error } = await supabase
        .from('reading_texts')
        .insert(olds.map((r, position) => ({ user_id: userId, exam_id: exam.id, position, title: r.title, body: r.body, section: r.section })))
        .select('id,position');
      if (error) throw error;
      for (const m of (made ?? []) as { id: string; position: number }[]) readingMap.set(olds[m.position].id, m.id);
    }

    // 2) Copiar las preguntas en el mismo orden
    const rows = opts.questions.map((q, position) => ({
      exam_id: exam.id,
      user_id: userId,
      position,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      answer: q.answer,
      explanation: q.explanation ?? null,
      imagen_url: q.imagen_url ?? null,
      section: q.section ?? null,
      reading_id: q.reading_id ? (readingMap.get(q.reading_id) ?? null) : null,
    }));
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await supabase.from('questions').insert(rows.slice(i, i + 200));
      if (error) throw error;
    }
  } catch (e) {
    // No dejar un simulacro vacío o incompleto (borrar el simulacro borra también lo que se alcanzó a copiar)
    await supabase.from('exams').delete().eq('id', exam.id);
    throw e;
  }
  return exam.id as string;
};

// ───────────────────────── Edición de simulacros ─────────────────────────

// Una pregunta en el formulario de edición. id === null significa "pregunta nueva".
export interface EditableQuestion {
  id: string | null;
  type: QType;
  prompt: string;
  options: QuestionOption[] | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  answer: any;
  explanation: string | null;
  imagen_url: string | null;
}

export interface ExamEdits {
  title: string;
  subject: string;
  description: string;
  /** Minutos del examen cronometrado; null = sin límite. */
  timeLimitMin: number | null;
}

export const fetchExamForEdit = async (examId: string): Promise<{ exam: Exam; questions: EditableQuestion[] }> => {
  const { data: exam, error: e1 } = await supabase.from('exams').select('*').eq('id', examId).single();
  if (e1) throw e1;
  const { data: qs, error: e2 } = await supabase
    .from('questions')
    .select('id,type,prompt,options,answer,explanation,imagen_url')
    .eq('exam_id', examId)
    .order('position', { ascending: true });
  if (e2) throw e2;
  return { exam: exam as Exam, questions: (qs ?? []) as EditableQuestion[] };
};

// Guarda los cambios sin recrear las preguntas existentes (así se conservan
// las etiquetas Mal/Ok/Bien/Excelente y el historial). El orden es a propósito:
// primero se actualiza y se agrega, y solo al final se elimina.
export const saveExamEdits = async (
  examId: string,
  edits: ExamEdits,
  questions: EditableQuestion[],
  deletedIds: string[],
): Promise<void> => {
  const { data: u } = await supabase.auth.getUser();
  const userId = u.user!.id;

  const indexed = questions.map((q, position) => ({ q, position }));

  // 1) Actualizar las preguntas que ya existían
  const updates = await Promise.all(
    indexed
      .filter(({ q }) => q.id)
      .map(({ q, position }) =>
        supabase
          .from('questions')
          .update({
            position,
            prompt: q.prompt.trim(),
            options: q.options,
            answer: q.answer,
            explanation: q.explanation?.trim() || null,
            imagen_url: q.imagen_url || null,
          })
          .eq('id', q.id!),
      ),
  );
  const failed = updates.find((r) => r.error);
  if (failed?.error) throw failed.error;

  // 2) Insertar las preguntas nuevas
  const fresh = indexed
    .filter(({ q }) => !q.id)
    .map(({ q, position }) => ({
      exam_id: examId,
      user_id: userId,
      position,
      type: q.type,
      prompt: q.prompt.trim(),
      options: q.options,
      answer: q.answer,
      explanation: q.explanation?.trim() || null,
      imagen_url: q.imagen_url || null,
    }));
  if (fresh.length) {
    const { error } = await supabase.from('questions').insert(fresh);
    if (error) throw error;
  }

  // 3) Eliminar las preguntas quitadas (su etiqueta se borra en cascada)
  if (deletedIds.length) {
    const { error } = await supabase.from('questions').delete().eq('exam_id', examId).in('id', deletedIds);
    if (error) throw error;
  }

  // 4) Actualizar el simulacro (título, tema, descripción y contador)
  const { error } = await supabase
    .from('exams')
    .update({
      title: edits.title.trim(),
      subject: edits.subject.trim() || null,
      description: edits.description.trim() || null,
      time_limit_min: edits.timeLimitMin,
      question_count: questions.length,
      updated_at: new Date().toISOString(),
    })
    .eq('id', examId);
  if (error) throw error;
};

// Guarda los cambios de UNA pregunta que ya existe (editar mientras practicas). No toca el resto del simulacro.
// Con RLS, un UPDATE sin permiso no da error: simplemente no cambia ninguna fila; por eso se comprueba que sí cambió.
export const updateQuestion = async (q: EditableQuestion): Promise<void> => {
  if (!q.id) throw new Error('La pregunta no tiene identificador.');
  const { data, error } = await supabase
    .from('questions')
    .update({
      prompt: q.prompt.trim(),
      options: q.options,
      answer: q.answer,
      explanation: q.explanation?.trim() || null,
      imagen_url: q.imagen_url || null,
    })
    .eq('id', q.id)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('No tienes permiso para editar esta pregunta (¿es de otra persona?).');
};

// ───────────────────────── Lista de repaso ─────────────────────────

export interface ReviewEntry {
  created_at: string;
  exam_id: string;
  exam_title: string;
  question: Question;
}

interface RawReviewRow {
  created_at: string;
  exam_id: string;
  questions: Question | null;
  exams: { title: string } | null;
}

// Ids de las preguntas que el usuario tiene guardadas en su lista de repaso
export const fetchReviewIds = async (): Promise<string[]> => {
  const { data, error } = await supabase.from('review_questions').select('question_id');
  if (error) throw error;
  return (data ?? []).map((r) => r.question_id as string);
};

export const addToReview = async (questionId: string, examId: string): Promise<void> => {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('review_questions')
    .upsert(
      { user_id: u.user!.id, question_id: questionId, exam_id: examId },
      { onConflict: 'user_id,question_id', ignoreDuplicates: true },
    );
  if (error) throw error;
};

export const removeFromReview = async (questionId: string): Promise<void> => {
  const { error } = await supabase.from('review_questions').delete().eq('question_id', questionId);
  if (error) throw error;
};

export const fetchReviewEntries = async (): Promise<ReviewEntry[]> => {
  const { data, error } = await supabase
    .from('review_questions')
    .select('created_at,exam_id,questions(*),exams(title)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as RawReviewRow[])
    .filter((r) => r.questions)
    .map((r) => ({
      created_at: r.created_at,
      exam_id: r.exam_id,
      exam_title: r.exams?.title ?? 'Simulacro',
      question: r.questions as Question,
    }));
};

// ───────────────────────── Repaso Rápido ─────────────────────────

// Repaso espaciado: cada etiqueta vuelve a salir en el Repaso Rápido pasados X días desde que la
// pusiste. "Mal" siempre está pendiente; "Excelente" (null) se considera dominada y no vuelve.
// Al repasar una pregunta y volver a etiquetarla, el reloj se reinicia (updated_at).
export const REVIEW_AFTER_DAYS: Record<QuestionTag, number | null> = {
  mal: 0,
  ok: 3,
  bien: 10,
  excelente: null,
};

const DAY_MS = 24 * 60 * 60 * 1000;

const isDue = (tag: QuestionTag, updatedAt: string): boolean => {
  const days = REVIEW_AFTER_DAYS[tag];
  if (days === null) return false;
  return Date.now() - new Date(updatedAt).getTime() >= days * DAY_MS;
};

// Cuántas preguntas tocan repasar hoy: las "Mal" + las "Ok"/"Bien" cuyo plazo ya venció
export const fetchWrongCount = async (): Promise<number> => {
  const { data, error } = await supabase
    .from('question_tags')
    .select('tag, updated_at')
    .in('tag', ['mal', 'ok', 'bien']);
  if (error) throw error;
  return ((data ?? []) as { tag: QuestionTag; updated_at: string }[]).filter((r) => isDue(r.tag, r.updated_at)).length;
};

// Preguntas con etiqueta "Mal" de UN simulacro, en el orden en que aparecen en él.
export const fetchExamQuestionsByTag = async (examId: string, tag: QuestionTag): Promise<Question[]> => {
  const { data, error } = await supabase
    .from('question_tags')
    .select('questions(*)')
    .eq('exam_id', examId)
    .eq('tag', tag);
  if (error) throw error;
  return ((data ?? []) as unknown as { questions: (Question & { position?: number }) | null }[])
    .map((r) => r.questions)
    .filter((q): q is Question & { position?: number } => q !== null)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
};

export const fetchExamWrongQuestions = (examId: string): Promise<Question[]> => fetchExamQuestionsByTag(examId, 'mal');
export const fetchExamGoodQuestions = (examId: string): Promise<Question[]> => fetchExamQuestionsByTag(examId, 'bien');

// Todas las preguntas que tocan repasar ("Mal" + "Ok"/"Bien" con plazo vencido) del usuario,
// de cualquier simulacro o biblioteca, en orden aleatorio. (La seguridad por usuario la aplica Supabase con RLS.)
export const fetchWrongQuestions = async (): Promise<Question[]> => {
  const { data, error } = await supabase
    .from('question_tags')
    .select('tag, updated_at, questions(*)')
    .in('tag', ['mal', 'ok', 'bien']);
  if (error) throw error;
  const list = ((data ?? []) as unknown as { tag: QuestionTag; updated_at: string; questions: Question | null }[])
    .filter((r) => isDue(r.tag, r.updated_at))
    .map((r) => r.questions)
    .filter((q): q is Question => q !== null);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

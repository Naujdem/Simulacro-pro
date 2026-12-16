import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  inserts: [] as { table: string; rows: Row | Row[] }[],
  deletes: [] as { table: string; id: unknown }[],
  failQuestions: false,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: (table: string) => ({
      insert: (rows: Row | Row[]) => {
        db.inserts.push({ table, rows });
        if (table === 'exams') return { select: () => ({ single: async () => ({ data: { id: 'new-exam' }, error: null }) }) };
        if (table === 'reading_texts')
          return { select: async () => ({ data: (rows as Row[]).map((r, i) => ({ id: `new-r${i}`, position: r.position })), error: null }) };
        return Promise.resolve({ error: db.failQuestions ? new Error('falló') : null });
      },
      select: () => ({
        in: async () => ({
          data: [
            { id: 'r2', title: 'Texto B', body: 'bbb', section: 'Lectura', position: 1 },
            { id: 'r1', title: 'Texto A', body: 'aaa', section: 'Lectura', position: 0 },
          ],
          error: null,
        }),
      }),
      delete: () => ({
        eq: async (_c: string, id: unknown) => {
          db.deletes.push({ table, id });
          return { error: null };
        },
      }),
    }),
  },
}));

import { createExamFromQuestions } from './api';
import type { Question } from '@/lib/grading';

const q = (id: string, extra: Partial<Question> = {}): Question => ({
  id,
  exam_id: 'old',
  type: 'multiple_choice',
  prompt: `Pregunta ${id}`,
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }],
  answer: { correct: ['a'] },
  explanation: 'porque sí',
  ...extra,
});

beforeEach(() => {
  db.inserts.length = 0;
  db.deletes.length = 0;
  db.failQuestions = false;
});

describe('createExamFromQuestions', () => {
  it('crea el simulacro con copias de las preguntas, en orden, sin arrastrar ids ni el simulacro de origen', async () => {
    const id = await createExamFromQuestions({ title: '  Falladas  ', questions: [q('x1'), q('x2', { section: 'Gramática', imagen_url: 'http://img' })], subject: 'Inglés', folderId: 'f1' });
    expect(id).toBe('new-exam');
    const exam = db.inserts.find((i) => i.table === 'exams')!.rows as Row;
    expect(exam).toMatchObject({ user_id: 'u1', title: 'Falladas', subject: 'Inglés', folder_id: 'f1', question_count: 2 });
    const rows = db.inserts.find((i) => i.table === 'questions')!.rows as Row[];
    expect(rows.map((r) => [r.exam_id, r.user_id, r.position, r.prompt])).toEqual([
      ['new-exam', 'u1', 0, 'Pregunta x1'],
      ['new-exam', 'u1', 1, 'Pregunta x2'],
    ]);
    expect(rows[0]).not.toHaveProperty('id');
    expect(rows[1]).toMatchObject({ section: 'Gramática', imagen_url: 'http://img', explanation: 'porque sí', answer: { correct: ['a'] } });
  });

  it('copia los textos de lectura y apunta cada pregunta a su copia', async () => {
    await createExamFromQuestions({ title: 'Con lecturas', questions: [q('x1', { reading_id: 'r1' }), q('x2', { reading_id: 'r2' }), q('x3', { reading_id: 'r1' })] });
    const readings = db.inserts.find((i) => i.table === 'reading_texts')!.rows as Row[];
    expect(readings.map((r) => [r.exam_id, r.title, r.position])).toEqual([
      ['new-exam', 'Texto A', 0],
      ['new-exam', 'Texto B', 1],
    ]);
    const rows = db.inserts.find((i) => i.table === 'questions')!.rows as Row[];
    expect(rows.map((r) => r.reading_id)).toEqual(['new-r0', 'new-r1', 'new-r0']);
  });

  it('si falla al copiar las preguntas, borra el simulacro a medias', async () => {
    db.failQuestions = true;
    await expect(createExamFromQuestions({ title: 'X', questions: [q('x1')] })).rejects.toThrow('falló');
    expect(db.deletes).toEqual([{ table: 'exams', id: 'new-exam' }]);
  });

  it('pide nombre y preguntas', async () => {
    await expect(createExamFromQuestions({ title: '  ', questions: [q('x1')] })).rejects.toThrow(/nombre/);
    await expect(createExamFromQuestions({ title: 'X', questions: [] })).rejects.toThrow(/preguntas/);
    expect(db.inserts).toHaveLength(0);
  });
});

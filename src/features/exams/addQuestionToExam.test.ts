import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ questions: [] as Row[], readings: [] as Row[], inserts: [] as { table: string; row: Row }[], updates: [] as Row[] }));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: (table: string) => ({
      select: () => ({
        eq: (col: string) => {
          if (table === 'questions') return { order: async () => ({ data: db.questions, error: null }) };
          if (col === 'id') return { maybeSingle: async () => ({ data: { title: 'Texto', body: 'abc', section: null }, error: null }) };
          return Promise.resolve({ data: db.readings, error: null });
        },
      }),
      insert: (row: Row) => {
        db.inserts.push({ table, row });
        if (table === 'reading_texts') return { select: () => ({ single: async () => ({ data: { id: 'new-r' }, error: null }) }) };
        return Promise.resolve({ error: null });
      },
      update: (row: Row) => ({
        eq: async () => {
          db.updates.push(row);
          return { error: null };
        },
      }),
    }),
  },
}));

import { addQuestionToExam } from './addQuestionToExam';
import type { Question } from '@/lib/grading';

const q: Question = {
  id: 'x1',
  exam_id: 'old',
  type: 'multiple_choice',
  prompt: '¿2 + 2?',
  options: [{ id: 'a', text: '4' }, { id: 'b', text: '5' }],
  answer: { correct: ['a'] },
  section: 'Matemáticas',
};
const there = (prompt: string, position: number, section: string | null = null): Row => ({ type: 'multiple_choice', prompt, options: q.options, answer: q.answer, imagen_url: null, section, position });

beforeEach(() => {
  db.questions = [];
  db.readings = [];
  db.inserts.length = 0;
  db.updates.length = 0;
});

describe('addQuestionToExam', () => {
  it('la agrega al final, actualiza el contador y no crea secciones nuevas', async () => {
    db.questions = [there('Otra', 0), there('Más', 4)];
    expect(await addQuestionToExam(q, 'dest')).toBe('agregada');
    expect(db.inserts[0].row).toMatchObject({ exam_id: 'dest', user_id: 'u1', position: 5, section: null, reading_id: null });
    expect(db.inserts[0].row).not.toHaveProperty('id');
    expect(db.updates[0]).toMatchObject({ question_count: 3 });
  });

  it('si el destino usa secciones: va en la suya o, si no existe, en la última', async () => {
    db.questions = [there('Otra', 0, 'Matemáticas'), there('Más', 1, 'Lectura')];
    await addQuestionToExam(q, 'dest');
    await addQuestionToExam({ ...q, section: 'Química' }, 'dest');
    expect(db.inserts.map((i) => i.row.section)).toEqual(['Matemáticas', 'Lectura']);
  });

  it('no la repite si ya está (aunque las opciones estén en otro orden)', async () => {
    db.questions = [{ ...there('¿2 + 2?', 0), options: [...q.options!].reverse() }];
    expect(await addQuestionToExam(q, 'dest')).toBe('repetida');
    expect(db.inserts).toHaveLength(0);
    expect(db.updates).toHaveLength(0);
  });

  it('copia el texto de lectura, o reutiliza el que ya esté', async () => {
    await addQuestionToExam({ ...q, reading_id: 'r1' }, 'dest');
    expect(db.inserts.map((i) => i.table)).toEqual(['reading_texts', 'questions']);
    expect(db.inserts[1].row.reading_id).toBe('new-r');
    db.inserts.length = 0;
    db.readings = [{ id: 'ya', title: 'Texto', body: 'abc', position: 0 }];
    await addQuestionToExam({ ...q, reading_id: 'r1' }, 'dest');
    expect(db.inserts.map((i) => i.table)).toEqual(['questions']);
    expect(db.inserts[0].row.reading_id).toBe('ya');
  });
});

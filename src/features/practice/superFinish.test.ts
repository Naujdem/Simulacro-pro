import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ inserts: [] as { table: string; rows: unknown }[], upserts: [] as { table: string; rows: unknown; opts: unknown }[] }));
vi.mock('@/lib/supabase', () => ({
  todayLocal: () => '2026-12-16',
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    rpc: async () => ({ error: null }),
    from: (table: string) => ({
      insert: (rows: unknown) => {
        db.inserts.push({ table, rows });
        return Object.assign(Promise.resolve({ error: null }), {
          select: () => ({ single: async () => ({ data: { id: 'att1' }, error: null }) }),
        });
      },
      upsert: async (rows: unknown, opts: unknown) => {
        db.upserts.push({ table, rows, opts });
        return { error: null };
      },
    }),
  },
}));

import { usePractice } from './practiceStore';
import type { Question } from '@/lib/grading';

const mk = (id: string, exam_id: string): Question => ({ id, exam_id, type: 'true_false', prompt: id, options: null, answer: { value: true } });
const yes = { type: 'true_false', value: true } as const;
const no = { type: 'true_false', value: false } as const;

beforeEach(() => {
  db.inserts.length = 0;
  db.upserts.length = 0;
  usePractice.getState().reset();
});

describe('Super simulacro: etiquetas al terminar', () => {
  it('marca "Mal" solo las falladas respondidas, cada una con su simulacro de origen', async () => {
    const s = usePractice.getState();
    s.start('super', [mk('a1', 'ex1'), mk('a2', 'ex1'), mk('b1', 'ex2'), mk('b2', 'ex2')], 'super', undefined, 'super', null);
    usePractice.getState().record(yes, true); // a1 bien
    usePractice.getState().record(no, false); // a2 mal
    usePractice.getState().record(no, false); // b1 mal
    usePractice.getState().leaveUnanswered(); // b2 en blanco: no se etiqueta (igual que en los otros modos)
    const summary = await usePractice.getState().finish();

    expect(summary.correct).toBe(1);
    expect(summary.total).toBe(4);
    expect(db.upserts).toHaveLength(1);
    const rows = db.upserts[0].rows as { question_id: string; exam_id: string; tag: string; user_id: string }[];
    expect(rows.map((r) => [r.question_id, r.exam_id, r.tag, r.user_id])).toEqual([
      ['a2', 'ex1', 'mal', 'u1'],
      ['b1', 'ex2', 'mal', 'u1'],
    ]);
    expect(db.upserts[0].opts).toEqual({ onConflict: 'user_id,question_id' });
  });

  it('los demás modos no etiquetan aquí (ya lo hacen pregunta por pregunta)', async () => {
    usePractice.getState().start('surprise', [mk('a1', 'ex1'), mk('a2', 'ex1')], 'surprise', undefined, 'surprise', null);
    usePractice.getState().record(no, false);
    usePractice.getState().record(yes, true);
    await usePractice.getState().finish();
    expect(db.upserts).toHaveLength(0);
  });
});

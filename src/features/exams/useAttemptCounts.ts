import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { countByExam, type AttemptRow } from './attemptCounts';

// PostgREST devuelve como máximo 1000 filas por consulta: se pide por páginas.
async function fetchAttemptCounts(): Promise<Record<string, number>> {
  const rows: AttemptRow[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await supabase
      .from('attempts')
      .select('exam_id')
      .eq('mode', 'full') // solo simulacros completos: un repaso parcial no cuenta como "repetir el simulacro"
      .not('finished_at', 'is', null)
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as AttemptRow[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  return countByExam(rows);
}

/** Devuelve una función: id de simulacro → cuántas veces lo has hecho completo. */
export function useAttemptCounts(): (examId: string) => number {
  const q = useQuery({ queryKey: ['attempt-counts'], queryFn: fetchAttemptCounts });
  return (examId) => q.data?.[examId] ?? 0;
}

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { HistoryAttempt } from './attemptHistory';

/** Todos los intentos terminados de un simulacro, del más reciente al más antiguo. */
export function useExamAttempts(examId: string) {
  return useQuery({
    queryKey: ['exam-attempts', examId],
    queryFn: async (): Promise<HistoryAttempt[]> => {
      const { data, error } = await supabase
        .from('attempts')
        .select('id,mode,total,correct,score,duration_sec,finished_at')
        .eq('exam_id', examId)
        .not('finished_at', 'is', null)
        .order('finished_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as HistoryAttempt[];
    },
  });
}

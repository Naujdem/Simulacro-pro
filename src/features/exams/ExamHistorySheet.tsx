import Icon from '@/components/Icon';
import { formatDuration, isFull, modeLabel, numberAttempts, summarize } from './attemptHistory';
import { useExamAttempts } from './useExamAttempts';

interface Props {
  examId: string;
  title: string;
  onClose: () => void;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Historial de un simulacro: cada vez que lo hiciste o lo repasaste, con cuántas preguntas estuvieron bien y mal. */
export default function ExamHistorySheet({ examId, title, onClose }: Props) {
  const q = useExamAttempts(examId);
  const list = q.data ?? [];
  const { full, review } = summarize(list);
  const nums = numberAttempts(list);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Historial de ${title}`}
        className="flex max-h-[90dvh] w-full max-w-sm animate-slideUp flex-col gap-4 rounded-3xl bg-white p-5 shadow-xl dark:bg-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-lg font-bold leading-tight">
              <Icon name="chart" size={18} /> Historial
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">{title}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="btn-ghost shrink-0 px-2">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-sky-50 p-3 dark:bg-sky-400/10">
            <div className="text-xl font-bold">{full}</div>
            <div className="text-xs text-slate-500">{full === 1 ? 'vez completo' : 'veces completo'}</div>
          </div>
          <div className="rounded-2xl bg-violet-50 p-3 dark:bg-violet-400/10">
            <div className="text-xl font-bold">{review}</div>
            <div className="text-xs text-slate-500">{review === 1 ? 'repaso' : 'repasos'}</div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {q.isLoading && <p className="text-sm text-slate-500">Cargando…</p>}
          {q.isError && <p className="text-sm text-red-600">{(q.error as Error).message}</p>}
          {!q.isLoading && !q.isError && list.length === 0 && (
            <p className="text-sm text-slate-500">Todavía no has terminado este simulacro ni ningún repaso.</p>
          )}
          {list.map((a) => {
            const wrong = a.total - a.correct;
            const pct = a.score != null ? Math.round(Number(a.score)) : a.total ? Math.round((100 * a.correct) / a.total) : 0;
            return (
              <div key={a.id} className="rounded-2xl border border-slate-100 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {isFull(a) ? 'Completo' : 'Repaso'} #{nums[a.id]}
                  </p>
                  <p className="text-sm font-bold">{pct}%</p>
                </div>
                <p className="text-xs text-slate-500">
                  {modeLabel(a.mode)} · {fmtDate(a.finished_at)}
                  {a.duration_sec != null ? ` · ${formatDuration(a.duration_sec)}` : ''}
                </p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">✔ {a.correct} bien</span>
                  <span className="mx-2 text-slate-300">|</span>
                  <span className="font-semibold text-red-600 dark:text-red-400">✘ {wrong} mal</span>
                  <span className="ml-2 text-xs text-slate-500">de {a.total}</span>
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Question } from '@/lib/grading';
import { createExamFromQuestions, fetchExams, fetchFolders, folderPath } from '@/features/exams/api';
import { addQuestionToExam } from '@/features/exams/addQuestionToExam';

interface Props {
  /** La pregunta ORIGINAL (con sus opciones en el orden guardado, no mezcladas). */
  question: Question;
  /** Simulacro del que viene (no se ofrece como destino). */
  examId: string;
  onClose: () => void;
}

/** Panel para copiar la pregunta que estás viendo a otro simulacro, nuevo o ya creado, sin salir de la práctica. */
export default function AddToExamSheet({ question, examId, onClose }: Props) {
  const qc = useQueryClient();
  const exams = useQuery({ queryKey: ['exams'], queryFn: fetchExams });
  const folders = useQuery({ queryKey: ['folders'], queryFn: fetchFolders });
  const [title, setTitle] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  const term = search.trim().toLowerCase();
  const list = (exams.data ?? []).filter((e) => e.id !== examId && e.title.toLowerCase().includes(term));

  async function run(action: () => Promise<string>) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      setDone(await action());
      void qc.invalidateQueries({ queryKey: ['exams'] });
    } catch (e) {
      setError(`${(e as Error).message || 'No se pudo guardar.'} Revisa tu conexión e inténtalo de nuevo.`);
    }
    setSaving(false);
  }

  const createNew = () =>
    run(async () => {
      // Sin sección: en un simulacro nuevo, las que agregues después quedan todas juntas
      await createExamFromQuestions({ title, questions: [{ ...question, section: null }] });
      return `Se creó «${title.trim()}» con esta pregunta.`;
    });

  const addTo = (id: string, name: string) =>
    run(async () => {
      const result = await addQuestionToExam(question, id);
      if (result === 'repetida') return `«${name}» ya tenía esta pregunta, no se repitió.`;
      // "Editar simulacro" debe volver a leer las preguntas
      qc.removeQueries({ queryKey: ['exam-edit', id] });
      return `Pregunta añadida a «${name}».`;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Añadir a un simulacro">
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-slate-50 shadow-xl sm:rounded-3xl dark:bg-slate-900">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-lg font-bold">Añadir a un simulacro</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="px-2 text-2xl text-slate-400">
            ✕
          </button>
        </div>
        {done ? (
          <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <p role="status" className="text-sm font-bold text-green-700 dark:text-green-300">
              ✓ {done}
            </p>
            <button type="button" onClick={onClose} className="btn-primary w-full">
              Seguir practicando
            </button>
          </div>
        ) : (
          <div className="space-y-4 overflow-y-auto px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (title.trim()) void createNew();
              }}
            >
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre del simulacro nuevo" aria-label="Nombre del simulacro nuevo" className="input min-w-0 flex-1" />
              <button type="submit" disabled={saving || !title.trim()} className="btn-primary shrink-0 disabled:opacity-50">
                Crear
              </button>
            </form>
            {error && (
              <p role="alert" className="text-sm font-bold text-red-600">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-500">O añadir a uno que ya tienes</p>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar simulacro…" aria-label="Buscar simulacro" className="input" />
              {exams.isLoading && <p className="text-sm text-slate-500">Cargando…</p>}
              {exams.isError && <p className="text-sm text-red-600">No se pudieron cargar tus simulacros. Revisa tu conexión.</p>}
              {exams.data && !list.length && <p className="text-sm text-slate-500">No hay simulacros para mostrar.</p>}
              <ul className="space-y-1">
                {list.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void addTo(e.id, e.title)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <span className="block text-sm font-bold">{e.title}</span>
                      <span className="block text-xs text-slate-500">
                        {[folderPath(folders.data ?? [], e.folder_id), `${e.question_count} preguntas`].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

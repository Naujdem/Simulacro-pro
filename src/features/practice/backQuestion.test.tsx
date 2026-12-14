// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {}, todayLocal: () => '2026-12-14' }));
vi.mock('@/lib/drive', () => ({ DriveError: class extends Error {}, connectDrive: vi.fn(), preloadGis: async () => undefined, uploadImage: vi.fn() }));
vi.mock('@/features/exams/api', () => ({ saveQuestionTag: vi.fn(), updateQuestion: vi.fn() }));

import { QuestionCard } from './QuestionCard';
import type { Question } from '@/lib/grading';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const q = { id: 'q1', type: 'true_false', prompt: '¿El agua hierve?', options: null, answer: { value: true }, explanation: null } as unknown as Question;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const byText = (t: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(t));

describe('volver a la pregunta anterior', () => {
  it('muestra la flecha antes de comprobar', () => {
    const onBack = vi.fn();
    act(() => root.render(<QuestionCard question={q} examId="e1" onNext={vi.fn()} onBack={onBack} />));
    act(() => (host.querySelector('[aria-label="Pregunta anterior"]') as HTMLButtonElement).click());
    expect(onBack).toHaveBeenCalled();
  });

  it('la anterior se ve ya respondida y no se puede contestar otra vez', () => {
    const onForward = vi.fn();
    act(() =>
      root.render(
        <QuestionCard
          question={q}
          examId="e1"
          onNext={vi.fn()}
          review={{ response: { type: 'true_false', value: false }, correct: false, onTag: vi.fn(), onForward }}
        />,
      ),
    );
    expect(byText('Comprobar')).toBeUndefined();
    expect(byText('Excelente')).toBeUndefined();
    expect(byText('Verdadero')!.disabled).toBe(true);
    act(() => byText('Siguiente')!.click());
    expect(onForward).toHaveBeenCalled();
  });

  it('se puede ocultar y volver a mostrar la respuesta marcada y la correcta', () => {
    act(() =>
      root.render(
        <QuestionCard
          question={q}
          examId="e1"
          onNext={vi.fn()}
          review={{ response: { type: 'true_false', value: false }, correct: false, onTag: vi.fn(), onForward: vi.fn() }}
        />,
      ),
    );
    expect(host.textContent).toContain('Respuesta correcta');
    act(() => byText('Ocultar respuesta')!.click());
    expect(host.textContent).not.toContain('Respuesta correcta');
    expect(host.textContent).not.toContain('Incorrecto');
    expect(byText('Verdadero')!.className).not.toContain('border-green');
    expect(byText('Falso')!.className).not.toContain('border-red');
    act(() => byText('Mostrar respuesta')!.click());
    expect(host.textContent).toContain('Respuesta correcta');
    expect(byText('Falso')!.className).toContain('border-red');
  });

  it('al mirar la anterior también se puede editar la pregunta', () => {
    act(() =>
      root.render(
        <QuestionCard
          question={q}
          examId="e1"
          onNext={vi.fn()}
          onEdited={vi.fn()}
          review={{ response: { type: 'true_false', value: true }, correct: true, onTag: vi.fn(), onForward: vi.fn() }}
        />,
      ),
    );
    expect(byText('Editar pregunta')).toBeDefined();
  });
});

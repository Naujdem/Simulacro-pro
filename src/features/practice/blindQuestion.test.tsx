// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {}, todayLocal: () => '2026-12-16' }));
vi.mock('@/lib/drive', () => ({ DriveError: class extends Error {}, connectDrive: vi.fn(), preloadGis: async () => undefined, uploadImage: vi.fn() }));
vi.mock('@/features/exams/api', () => ({ saveQuestionTag: vi.fn(), updateQuestion: vi.fn() }));

import { QuestionCard } from './QuestionCard';
import type { Question } from '@/lib/grading';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const q = { id: 'q1', type: 'true_false', prompt: '¿El agua hierve a 100 °C?', options: null, answer: { value: true }, explanation: 'A nivel del mar.' } as unknown as Question;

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

describe('modo a ciegas (Super simulacro)', () => {
  it('al responder avanza de una vez, sin decir si estuvo bien ni pedir etiqueta', () => {
    const onNext = vi.fn();
    act(() => root.render(<QuestionCard question={q} examId="e1" onNext={onNext} blind />));
    expect(byText('Comprobar')).toBeUndefined();
    act(() => byText('Falso')!.click());
    act(() => byText('Siguiente')!.click());
    // Respondió mal (era Verdadero): se registra como incorrecta, sin etiqueta
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledWith({ type: 'true_false', value: false }, false);
    // Nada de "Correcto/Incorrecto", respuesta correcta ni explicación en pantalla
    expect(host.textContent).not.toMatch(/Correcto|Incorrecto|Respuesta correcta|Explicación|nivel del mar/);
    expect(byText('Excelente')).toBeUndefined();
  });

  it('una respuesta acertada tampoco muestra nada y se registra como correcta', () => {
    const onNext = vi.fn();
    act(() => root.render(<QuestionCard question={q} examId="e1" onNext={onNext} blind />));
    act(() => byText('Verdadero')!.click());
    act(() => byText('Siguiente')!.click());
    expect(onNext).toHaveBeenCalledWith({ type: 'true_false', value: true }, true);
    expect(host.textContent).not.toMatch(/Correcto|Incorrecto/);
  });

  it('un doble toque no registra la respuesta dos veces', () => {
    const onNext = vi.fn();
    act(() => root.render(<QuestionCard question={q} examId="e1" onNext={onNext} blind />));
    act(() => byText('Verdadero')!.click());
    const next = byText('Siguiente')!;
    act(() => {
      next.click();
      next.click();
    });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('sin el modo a ciegas sigue igual: comprueba y muestra el resultado', () => {
    act(() => root.render(<QuestionCard question={q} examId="e1" onNext={vi.fn()} />));
    act(() => byText('Falso')!.click());
    act(() => byText('Comprobar')!.click());
    expect(host.textContent).toMatch(/Incorrecto/);
    expect(host.textContent).toMatch(/Respuesta correcta/);
  });
});

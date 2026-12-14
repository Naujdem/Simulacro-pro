import { useState, type ReactNode } from 'react';
import { AudioButton } from '@/components/AudioButton';
import type { NumberedCard } from './media';

interface Props {
  word: string;
  card: NumberedCard;
  /** Traducción de la frase; vacía si la ficha no la trae. */
  hint: string;
  flipped: boolean;
  frontAudios: string[];
  backAudios: string[];
  image?: ReactNode;
}

export default function NumberedCardView({ word, card, hint, flipped, frontAudios, backAudios, image }: Props) {
  // Con dos audios: el primero es de la palabra y el segundo de la frase, estén en el lado que estén
  const all = [...frontAudios, ...backAudios];
  const [wordAudios, exampleAudios] = all.length === 2 ? [[all[0]], [all[1]]] : [frontAudios, backAudios];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <p lang="en" className="break-words text-4xl font-bold">
          {word}
        </p>
        {wordAudios.map((ref) => (
          <AudioButton key={ref} src={ref} size="sm" />
        ))}
      </div>

      {flipped && (
        <>
          {image}
          <div className="space-y-1 text-lg font-semibold leading-snug">
            {card.definitions.map((d, i) => (
              <p key={i}>{d}</p>
            ))}
          </div>
          <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/50">
            <div className="flex items-center gap-3">
              <p lang="en" className="min-w-0 flex-1 whitespace-pre-line text-base leading-snug">
                {card.example}
              </p>
              {exampleAudios.map((ref) => (
                <AudioButton key={ref} src={ref} size="sm" />
              ))}
            </div>
            {hint && <HiddenTranslation text={hint} />}
          </div>
        </>
      )}
    </div>
  );
}

export function HiddenTranslation({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <p className="mt-2 whitespace-pre-line border-l-2 border-sky-400 pl-3 text-[15px] leading-snug text-slate-500 dark:text-slate-400">{text}</p>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="mt-2 text-sm font-bold text-sky-500 underline">
      Ver traducción
    </button>
  );
}

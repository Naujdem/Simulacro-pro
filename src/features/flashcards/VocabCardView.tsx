import { useState, type ReactNode } from 'react';
import { AudioButton } from '@/components/AudioButton';
import type { VocabCard } from './media';

interface Props {
  card: VocabCard;
  flipped: boolean;
  wordAudios: string[];
  /** Audios del reverso en el orden de la tarjeta: definición y ejemplo. */
  sentenceAudios: string[];
  image?: ReactNode;
}

export default function VocabCardView({ card, flipped, wordAudios, sentenceAudios, image }: Props) {
  const [spanish, setSpanish] = useState(false);
  // Solo se ponen junto a cada frase si son exactamente dos; si no, van juntos al final
  const paired = sentenceAudios.length === 2 && !!card.example;

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-center">
        <p lang="en" className="break-words text-4xl font-bold">
          {card.word}
        </p>
        <p className="whitespace-pre-line text-sm text-slate-400">{card.phonetic}</p>
        {flipped && <p className="pt-1 text-xl font-semibold text-sky-600 dark:text-sky-300">{card.translation}</p>}
      </div>

      {wordAudios.length > 0 && (
        <div className="flex justify-center gap-3">
          {wordAudios.map((ref) => (
            <AudioButton key={ref} src={ref} />
          ))}
        </div>
      )}

      {flipped && (
        <>
          {image}
          <Sentence label="Significado" text={card.definition} translation={spanish ? card.definitionEs : undefined} audio={paired ? sentenceAudios[0] : undefined} />
          {card.example && <Sentence label="Ejemplo" text={card.example} translation={spanish ? card.exampleEs : undefined} audio={paired ? sentenceAudios[1] : undefined} />}
          {!paired && sentenceAudios.length > 0 && (
            <div className="flex flex-wrap justify-center gap-3">
              {sentenceAudios.map((ref) => (
                <AudioButton key={ref} src={ref} />
              ))}
            </div>
          )}

          {!spanish && card.definitionEs && (
            <button onClick={() => setSpanish(true)} className="w-full text-sm font-bold text-sky-500">
              Ver traducción
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Sentence({ label, text, translation, audio }: { label: string; text: string; translation?: string; audio?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3 text-left dark:bg-slate-900/50">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase text-slate-400">{label}</p>
        <p lang="en" className="whitespace-pre-line text-base leading-snug">
          {text}
        </p>
        {translation && (
          <p className="mt-2 whitespace-pre-line border-l-2 border-sky-400 pl-3 text-[15px] leading-snug text-slate-500 dark:text-slate-400">
            {translation}
          </p>
        )}
      </div>
      {audio && <AudioButton src={audio} size="sm" />}
    </div>
  );
}

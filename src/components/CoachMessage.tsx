import type { ReactNode } from 'react';

import { t, useLang, type Localized } from '@/i18n';
import type { MoveQuality, Score } from '@/types';

import { figurine, QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { describeScore, formatScore } from './score';

type CoachMessageProps = {
  /** Lance ou assunto: use moveLabel(move) para lances. */
  title: string;
  quality?: MoveQuality | null;
  comment: Localized | string;
  /** Avaliação depois do lance: aparece em palavras, com o número ao lado. */
  score?: Score | null;
  tip?: Localized | string | null;
  /** O coach ainda está pensando; mantém o texto anterior esmaecido. */
  pending?: boolean;
  actions?: ReactNode;
};

const read = (text: Localized | string) =>
  figurine(typeof text === 'string' ? text : t(text));

/** O comentário de um lance, como num livro anotado. Fica bem dentro de `sheet`. */
export function CoachMessage({
  title,
  quality,
  comment,
  score,
  tip,
  pending = false,
  actions,
}: CoachMessageProps) {
  useLang();
  return (
    <section
      aria-live="polite"
      aria-busy={pending}
      className={`grid content-start gap-3 transition-opacity ${pending ? 'opacity-60' : ''}`}
    >
      <header>
        <h2 className="notation flex items-center gap-2.5 text-xl">
          {title}
          {quality && <QualityMark quality={quality} className="size-7" />}
        </h2>
        {(quality || score) && (
          <p className="mt-1 text-sm text-muted first-letter:uppercase">
            {quality && <span aria-hidden>{QUALITY[quality].label}</span>}
            {quality && score && ', '}
            {score && `${describeScore(score)} (${formatScore(score)})`}
          </p>
        )}
      </header>
      <p className="max-w-[34rem]">{read(comment)}</p>
      {tip && (
        <p className="max-w-[34rem]">
          <strong>{t('Dica:', 'Tip:')}</strong> {read(tip)}
        </p>
      )}
      {actions && <div className="mt-1 flex flex-wrap items-center gap-2">{actions}</div>}
    </section>
  );
}

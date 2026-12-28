import type { ReactNode } from 'react';

import type { MoveQuality, Score } from '@/types';

import { figurine, QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { describeScore, formatScore } from './score';

type CoachMessageProps = {
  /** Lance ou assunto: use moveLabel(move) para lances. */
  title: string;
  quality?: MoveQuality | null;
  comment: string;
  /** Avaliação depois do lance: aparece em palavras, com o número ao lado. */
  score?: Score | null;
  tip?: string | null;
  /** O coach ainda está pensando; mantém o texto anterior esmaecido. */
  pending?: boolean;
  actions?: ReactNode;
};

export function CoachMessage({
  title,
  quality,
  comment,
  score,
  tip,
  pending = false,
  actions,
}: CoachMessageProps) {
  return (
    <section
      aria-live="polite"
      aria-busy={pending}
      style={{ borderColor: quality ? QUALITY[quality].color : 'var(--color-edge)' }}
      className={`grid content-start gap-2 border-l-4 pl-4 transition-opacity ${pending ? 'opacity-60' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-xl">{title}</h2>
        {quality && (
          <p className="flex items-center gap-2 font-semibold">
            <QualityMark quality={quality} className="size-6 text-sm" />
            <span aria-hidden>{QUALITY[quality].label}</span>
          </p>
        )}
      </div>
      <p className="max-w-prose">{figurine(comment)}</p>
      {score && (
        <p>
          Agora: <strong>{describeScore(score)}</strong>{' '}
          <span className="text-muted tabular-nums">({formatScore(score)})</span>
        </p>
      )}
      {tip && (
        <p className="max-w-prose text-muted">
          <strong className="text-ink">Dica:</strong> {figurine(tip)}
        </p>
      )}
      {actions && <div className="mt-1 flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}

import { t, useLang } from '@/i18n';
import type { Color, Score } from '@/types';

import { describeScore, formatScore, winPercent } from './score';

type EvalBarProps = { score: Score | null; orientation?: Color };

/** Barra vertical: marfim = brancas, ébano = pretas. Estica até a altura do vizinho. */
export function EvalBar({ score, orientation = 'w' }: EvalBarProps) {
  useLang();
  const white = score ? winPercent(score) : 50;
  const whiteAtBottom = orientation === 'w';
  const leaderAtBottom = white >= 50 === whiteAtBottom;
  return (
    <div
      role="img"
      aria-label={
        score
          ? `${t('Avaliação', 'Evaluation')}: ${describeScore(score)}`
          : t('Avaliação ainda não calculada', 'Not evaluated yet')
      }
      title={score ? describeScore(score) : undefined}
      className="relative w-6 overflow-hidden rounded-sm bg-ebony"
    >
      <span
        className={`absolute inset-x-0 h-full bg-ivory transition-transform duration-250 ease-land ${whiteAtBottom ? 'bottom-0 origin-bottom' : 'top-0 origin-top'}`}
        style={{ transform: `scaleY(${white / 100})` }}
      />
      <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-cloth" />
      <span
        className={`absolute inset-x-0 notation text-center text-[0.6875rem] leading-6 font-semibold tracking-tighter ${leaderAtBottom ? 'bottom-0' : 'top-0'} ${white >= 50 ? 'text-ebony' : 'text-ink'}`}
      >
        {score ? formatScore(score).replace(/^[+−]/, '').replace('Mate', '#') : '…'}
      </span>
    </div>
  );
}

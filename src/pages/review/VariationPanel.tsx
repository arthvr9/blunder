import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { AlternativesList } from '@/components/AlternativesList';
import { CoachMessage } from '@/components/CoachMessage';
import { describeMove, figurine, moveLabel } from '@/components/notation';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { evaluate, judgeMove } from '@/engine';
import { t, useLang } from '@/i18n';
import type { Alternative } from '@/types';

import { toAlternatives, type PlayedMove, type Variation } from './variation';

/** Avalia ao vivo o último lance testado. Trocar de lance cancela a busca que estava rodando. */
export function useLiveEval(step: PlayedMove | undefined) {
  const options = { staleTime: Infinity, networkMode: 'always' } as const;
  const position = useQuery({
    queryKey: ['variante-posicao', step?.fenAfter],
    queryFn: step ? ({ signal }) => evaluate(step.fenAfter, { signal }) : skipToken,
    placeholderData: keepPreviousData, // a barra não volta ao meio a cada lance
    ...options,
  });
  const ready = !position.isPlaceholderData && position.data;
  const judged = useQuery({
    queryKey: ['variante-lance', step?.fenBefore, step?.uci],
    // Depois da posição: a barra e as setas saem primeiro, e o julgamento reaproveita a busca.
    queryFn:
      step && ready ? ({ signal }) => judgeMove(step.fenBefore, step.uci, { signal }) : skipToken,
    ...options,
  });
  const lines = useMemo(() => (ready ? toAlternatives(ready.fen, ready.lines) : []), [ready]);
  return {
    score: step && position.data ? position.data.score : null,
    review: judged.data ?? null,
    lines,
    failed: position.isError || judged.isError,
    retry: () => void (position.isError ? position : judged).refetch(),
  };
}

type VariationPanelProps = {
  variation: Variation;
  step: PlayedMove;
  live: ReturnType<typeof useLiveEval>;
  /** A posição na tela já é fim de jogo. */
  over: boolean;
  onSelect: (at: number) => void;
  onPreview: (alternative: Alternative | null) => void;
  onPlay: (alternative: Alternative) => void;
};

/** A linha que a pessoa está testando, no lugar do comentário da partida. */
export function VariationPanel({
  variation,
  step,
  live,
  over,
  onSelect,
  onPreview,
  onPlay,
}: VariationPanelProps) {
  useLang();
  return (
    <>
      <div className="grid gap-0.5">
        <h2 className="font-sans text-sm text-muted">{t('Sua variante', 'Your line')}</h2>
        <ol className="-mx-1 flex max-h-22 flex-wrap overflow-y-auto">
          {variation.moves.map((move, index) => (
            <li key={move.ply}>
              <button
                type="button"
                aria-current={index + 1 === variation.at ? 'step' : undefined}
                onClick={() => onSelect(index + 1)}
                className="notation min-h-8 rounded-sm px-1.5 text-sm -outline-offset-2 hover:bg-raised aria-[current]:bg-ink aria-[current]:text-ground max-lg:min-h-10"
              >
                {index === 0 || move.color === 'w' ? moveLabel(move) : figurine(move.san)}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="-mr-2 min-h-0 overflow-y-auto overscroll-contain pr-2">
        {live.failed ? (
          <Notice
            kind="error"
            title={t('A avaliação não saiu', 'Couldn’t evaluate this move')}
            action={<Button onClick={live.retry}>{t('Tentar de novo', 'Try again')}</Button>}
          >
            {t('O lance continua no tabuleiro.', 'The move is still on the board.')}
          </Notice>
        ) : (
          <CoachMessage
            title={moveLabel(step)}
            quality={live.review?.quality ?? null}
            comment={live.review?.comment ?? `${describeMove(step.san)}.`}
            score={live.review?.scoreAfter ?? null}
            tip={live.review?.tip ?? null}
            pending={!live.review}
          />
        )}
      </div>
      {!over && !live.failed && (
        <div>
          <h2 className="mb-0.5 font-sans text-sm text-muted">
            {t('Melhor continuação', 'Best continuation')}
          </h2>
          {live.lines.length > 0 ? (
            <AlternativesList
              alternatives={live.lines}
              onPreview={onPreview}
              onSelect={(line) => line && onPlay(line)}
            />
          ) : (
            <p className="text-muted">{t('Calculando…', 'Thinking…')}</p>
          )}
        </div>
      )}
    </>
  );
}

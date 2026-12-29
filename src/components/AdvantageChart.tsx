import { memo, useId, useState } from 'react';

import { t, useLang, type Lang } from '@/i18n';
import { isError, type AdvantageSpan, type GameReview, type MoveReview, type Score } from '@/types';

import { moveLabel, moveNumber, QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { describeScore, formatScore, winPercent } from './score';

type ChartReview = Pick<GameReview, 'initialScore' | 'moves' | 'spans' | 'turningPoints'>;

type AdvantageChartProps = {
  review: ChartReview;
  /** 0 = posição inicial. */
  currentPly: number;
  onSelectPly: (ply: number) => void;
  /** Desenha a curva da esquerda para a direita ao montar, no lugar da barra de progresso cheia. */
  reveal?: boolean;
};

const SPAN_CLASS: Record<AdvantageSpan['side'], string> = {
  w: 'bg-ivory text-ebony',
  b: 'bg-ebony text-ivory',
  equal: 'bg-cloth',
};

/** O que merece um selo no gráfico: erros e os lances que deram gosto de jogar. */
const isMarked = ({ quality }: MoveReview) =>
  isError(quality) || quality === 'brilliant' || quality === 'great' || quality === 'tricky';

/** "12–35", ou "12" quando o trecho cabe num lance só. */
export function spanRange(moves: MoveReview[], { from, to }: AdvantageSpan): string {
  const [first, last] = [Math.max(from, 1), to].map((ply) => {
    const move = moves[ply - 1];
    return move ? moveNumber(move.fenBefore) : 1;
  });
  return first === last ? `${first}` : `${first}–${last}`;
}

/** A linha do tempo da partida: marfim quando as brancas estão melhor, ébano quando as pretas. */
export function AdvantageChart({
  review,
  currentPly,
  onSelectPly,
  reveal = false,
}: AdvantageChartProps) {
  const lang = useLang();
  const [hoverPly, setHoverPly] = useState<number | null>(null);
  const { moves, initialScore } = review;
  const total = moves.length;
  if (total === 0) return null;

  const scoreAt = (ply: number): Score => moves[ply - 1]?.scoreAfter ?? initialScore;
  const describe = (ply: number) => {
    const move = moves[ply - 1];
    const name = move ? moveLabel(move) : t('Posição inicial', 'Starting position');
    const quality = move ? `, ${QUALITY[move.quality].label.toLowerCase()}` : '';
    return `${name}${quality}, ${describeScore(scoreAt(ply))}`;
  };
  const x = (ply: number) => (ply / total) * 100;
  const hovered = hoverPly === null ? undefined : moves[hoverPly - 1];

  return (
    <section
      aria-label={t('Quem esteve melhor', 'Who was better')}
      className="relative rounded-sm select-none has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return;
        const box = event.currentTarget.getBoundingClientRect();
        const ply = Math.round(((event.clientX - box.left) / box.width) * total);
        setHoverPly(Math.min(total, Math.max(0, ply)));
      }}
      onPointerLeave={() => setHoverPly(null)}
    >
      <div className="relative overflow-hidden rounded-sm">
        <Plot review={review} lang={lang} />
        {/* Cursor: as duas camadas têm o tamanho do gráfico, e só `transform` muda. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 transition-transform duration-200 ease-land"
          style={{ transform: `translateX(${x(currentPly)}%)` }}
        >
          <span className="absolute inset-y-0 -left-px w-0.5 bg-ink outline-2 outline-ebony" />
        </span>
        {hoverPly !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 w-px bg-ink/80"
            style={{ left: `${x(hoverPly)}%` }}
          />
        )}
        {reveal && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 z-[3] origin-right animate-[wipe_1100ms_cubic-bezier(0.4,0,0.3,1)_forwards] bg-ivory"
          />
        )}
      </div>
      {hoverPly !== null && (
        <p
          aria-hidden
          className="pointer-events-none absolute bottom-full z-40 mb-1 flex -translate-x-1/2 items-center gap-2 rounded-sm bg-ebony px-2.5 py-1 text-sm whitespace-nowrap text-ivory"
          style={{ left: `clamp(9rem, ${x(hoverPly)}%, 100% - 9rem)` }}
        >
          <strong className="notation">
            {hovered ? moveLabel(hovered) : t('Posição inicial', 'Starting position')}
          </strong>
          {hovered && hovered.quality !== 'good' && (
            <QualityMark quality={hovered.quality} className="size-4" />
          )}
          {describeScore(scoreAt(hoverPly))}
          <span className="notation">{formatScore(scoreAt(hoverPly))}</span>
        </p>
      )}
      {/* Um range nativo cobre tudo: dá clique, arraste, teclado e leitura de tela. */}
      <input
        type="range"
        aria-label={t('Lance no gráfico', 'Move on the chart')}
        aria-valuetext={describe(currentPly)}
        min={0}
        max={total}
        step={1}
        value={currentPly}
        onChange={(event) => onSelectPly(event.target.valueAsNumber)}
        className="absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:size-px [&::-webkit-slider-thumb]:size-px [&::-webkit-slider-thumb]:appearance-none"
      />
    </section>
  );
}

/** Tudo que não muda ao navegar. */
const Plot = memo(function Plot({ review }: { review: ChartReview; lang: Lang }) {
  const { moves, spans, turningPoints, initialScore } = review;
  const clipId = useId();
  const total = moves.length;
  const wins = [initialScore, ...moves.map((move) => move.scoreAfter)].map(winPercent);
  const left = (ply: number) => `${(ply / total) * 100}%`;
  const curve = wins.map((win, ply) => `${ply},${100 - win}`).join(' L');
  const names = { w: t('Brancas', 'White'), b: t('Pretas', 'Black') };
  return (
    <>
      <div className="relative h-(--chart-height,5.5rem) bg-cloth">
        <svg
          aria-hidden
          viewBox={`0 0 ${total} 100`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          <clipPath id={`${clipId}w`}>
            <rect width={total} height="50" />
          </clipPath>
          <clipPath id={`${clipId}b`}>
            <rect y="50" width={total} height="50" />
          </clipPath>
          <path
            d={`M0,50 L${curve} L${total},50 Z`}
            clipPath={`url(#${clipId}w)`}
            className="fill-ivory"
          />
          <path
            d={`M0,50 L${curve} L${total},50 Z`}
            clipPath={`url(#${clipId}b)`}
            className="fill-ebony"
          />
          <path
            d={`M${curve}`}
            vectorEffect="non-scaling-stroke"
            className="fill-none stroke-ink stroke-[1.5] [stroke-linejoin:round]"
          />
        </svg>
        {turningPoints.map((ply) => (
          <span
            key={ply}
            aria-hidden
            className="absolute inset-y-0 w-px bg-edge"
            style={{ left: left(ply) }}
          />
        ))}
        {/* O selo fica sobre a curva, onde a partida mudou. Os maiores são as viradas. */}
        {moves.filter(isMarked).map(({ ply, quality }) => {
          const turn = turningPoints.includes(ply);
          const height = Math.min(88, Math.max(12, 100 - (wins[ply] ?? 50)));
          return (
            <span
              key={ply}
              aria-hidden
              className={`absolute flex -translate-1/2 ${turn ? 'z-[2]' : 'z-[1]'}`}
              style={{ left: left(ply), top: `${height}%` }}
            >
              <QualityMark
                quality={quality}
                className={`ring-1 ring-ebony ${turn ? 'size-3.5 sm:size-[1.375rem]' : 'size-2 sm:size-3.5'}`}
              />
            </span>
          );
        })}
      </div>
      <div aria-hidden className="relative mt-0.5 h-5">
        {spans.map((span) => {
          const start = Math.max(span.from - 0.5, 0);
          const end = Math.min(span.to + 0.5, total);
          return (
            <span
              key={span.from}
              className={`@container absolute inset-y-0 overflow-hidden border-r-2 border-ground text-center text-xs leading-5 font-semibold ${SPAN_CLASS[span.side]}`}
              style={{ left: left(start), width: left(end - start) }}
            >
              {span.side !== 'equal' && (
                <>
                  <span className="hidden @min-[3.75rem]:inline">{names[span.side]}</span>
                  <span className="hidden @min-[6.5rem]:inline"> {spanRange(moves, span)}</span>
                </>
              )}
            </span>
          );
        })}
      </div>
    </>
  );
});

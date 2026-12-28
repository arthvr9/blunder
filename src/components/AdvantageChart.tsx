import { useId, useState } from 'react';

import type { AdvantageSpan, GameReview, MoveReview, Score } from '@/types';

import { moveLabel, moveNumber, QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { describeScore, formatScore, winPercent } from './score';
import { SideMark } from './SideMark';

type AdvantageChartProps = {
  review: Pick<GameReview, 'initialScore' | 'moves' | 'spans' | 'turningPoints'>;
  /** 0 = posição inicial. */
  currentPly: number;
  onSelectPly: (ply: number) => void;
};

const SPAN: Record<AdvantageSpan['side'], { name: string; sentence: string; className: string }> = {
  w: { name: 'Brancas', sentence: 'brancas melhor', className: 'bg-ivory text-ebony' },
  b: { name: 'Pretas', sentence: 'pretas melhor', className: 'bg-ebony text-ink' },
  equal: { name: 'Igual', sentence: 'jogo equilibrado', className: 'bg-cloth text-ink' },
};

const ERROR_DOT = { w: 'bg-ivory ring-ebony', b: 'bg-ebony ring-ivory' };

const isError = (move: MoveReview) => move.quality === 'mistake' || move.quality === 'blunder';

export function AdvantageChart({ review, currentPly, onSelectPly }: AdvantageChartProps) {
  const { moves, spans, turningPoints } = review;
  const clipId = useId();
  const [hoverPly, setHoverPly] = useState<number | null>(null);

  const total = moves.length;
  if (total === 0) return null;

  const scoreAt = (ply: number): Score => moves[ply - 1]?.scoreAfter ?? review.initialScore;
  const wins = [review.initialScore, ...moves.map((m) => m.scoreAfter)].map(winPercent);
  const left = (ply: number) => `${(ply / total) * 100}%`;
  const top = (ply: number) => `${100 - (wins[ply] ?? 50)}%`;
  const curve = wins.map((win, ply) => `${ply},${100 - win}`).join(' L');
  const describe = (ply: number) => {
    const move = moves[ply - 1];
    const quality =
      move && move.quality !== 'good' ? `, ${QUALITY[move.quality].label.toLowerCase()}` : '';
    return `${move ? moveLabel(move) : 'Posição inicial'}${quality}: ${describeScore(scoreAt(ply))}`;
  };
  const rangeText = (span: AdvantageSpan) => {
    const [first, last] = [moves[Math.max(span.from, 1) - 1], moves[span.to - 1]].map((m) =>
      m ? moveNumber(m.fenBefore) : 1,
    );
    return first === last ? `${first}` : `${first}–${last}`;
  };

  const shownPly = hoverPly ?? currentPly;
  const shownMove = moves[shownPly - 1];
  const turns: { ply: number; move: MoveReview; level: number }[] = [];
  for (const ply of turningPoints) {
    const move = moves[ply - 1];
    if (!move) continue;
    // Viradas vizinhas descem um degrau para os números não se cobrirem (9% ≈ 20px no celular).
    const previous = turns.at(-1);
    const close = previous && (ply - previous.ply) / total < 0.09;
    turns.push({ ply, move, level: close ? previous.level + 1 : 0 });
  }
  const ticks = moves.filter((m) => m.color === 'w' && moveNumber(m.fenBefore) % 10 === 0);

  return (
    <section aria-label="Vantagem ao longo da partida" className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg">Quem esteve melhor</h2>
        <p className="flex min-h-6 items-center gap-2 tabular-nums">
          <strong>{shownMove ? moveLabel(shownMove) : 'Posição inicial'}</strong>
          {shownMove && shownMove.quality !== 'good' && <QualityMark quality={shownMove.quality} />}
          <span className="text-muted">
            {describeScore(scoreAt(shownPly))} ({formatScore(scoreAt(shownPly))})
          </span>
        </p>
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div aria-hidden className="flex h-44 flex-col justify-between text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <SideMark color="w" /> Brancas
          </span>
          <span>Igual</span>
          <span className="flex items-center gap-1.5">
            <SideMark color="b" /> Pretas
          </span>
        </div>

        <div
          className="relative rounded-sm has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-focus"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const ply = Math.round(((event.clientX - box.left) / box.width) * total);
            setHoverPly(Math.min(total, Math.max(0, ply)));
          }}
          onPointerLeave={() => setHoverPly(null)}
        >
          {/* Lance atual: atravessa o gráfico e a faixa de trechos. */}
          <span
            aria-hidden
            className="absolute inset-y-0 z-[1] w-0.5 -translate-x-1/2 bg-ink ring-2 ring-ebony"
            style={{ left: left(currentPly) }}
          />

          <div className="relative h-44 bg-cloth">
            <svg
              aria-hidden
              viewBox={`0 0 ${total} 100`}
              preserveAspectRatio="none"
              className="absolute inset-0 size-full rounded-sm"
            >
              <clipPath id={`${clipId}w`}>
                <rect width={total} height="50" />
              </clipPath>
              <clipPath id={`${clipId}b`}>
                <rect y="50" width={total} height="50" />
              </clipPath>
              {[25, 75].map((y) => (
                <line
                  key={y}
                  x2={total}
                  y1={y}
                  y2={y}
                  vectorEffect="non-scaling-stroke"
                  className="stroke-edge"
                />
              ))}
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
              <line
                x2={total}
                y1="50"
                y2="50"
                vectorEffect="non-scaling-stroke"
                className="stroke-edge"
              />
              <path
                d={`M${curve}`}
                vectorEffect="non-scaling-stroke"
                className="fill-none stroke-ink stroke-2 [stroke-linejoin:round]"
              />
            </svg>

            {/* Erros comuns ficam discretos, na cor de quem errou; a cor viva é só das viradas. */}
            {moves
              .filter((move) => isError(move) && !turningPoints.includes(move.ply))
              .map((move) => (
                <span
                  key={move.ply}
                  aria-hidden
                  className={`absolute size-1.5 -translate-1/2 rounded-full ring-2 ${ERROR_DOT[move.color]}`}
                  style={{ left: left(move.ply), top: top(move.ply) }}
                />
              ))}
            {turns.map(({ ply, level }, index) => (
              <span
                key={ply}
                aria-hidden
                className={`absolute inset-y-0 z-[2] w-0.5 -translate-x-1/2 ${ply === currentPly ? '' : 'bg-focus'}`}
                style={{ left: left(ply) }}
              >
                <span
                  className="absolute left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-sm bg-focus text-xs font-extrabold text-ebony"
                  style={{ top: `${level * 1.4 - 0.5}rem` }}
                >
                  {index + 1}
                </span>
              </span>
            ))}
            {hoverPly !== null && (
              <span
                aria-hidden
                className="absolute inset-y-0 w-px bg-ink/70"
                style={{ left: left(hoverPly) }}
              />
            )}
          </div>

          <div aria-hidden className="relative mt-0.5 h-6">
            {spans.map((span) => {
              const start = Math.max(span.from - 0.5, 0);
              const end = Math.min(span.to + 0.5, total);
              const { name, className } = SPAN[span.side];
              return (
                <span
                  key={span.from}
                  className={`@container absolute inset-y-0 overflow-hidden rounded-sm border-x border-ground text-center text-xs leading-6 font-semibold ${className}`}
                  style={{ left: left(start), width: left(end - start) }}
                >
                  <span className="hidden @min-[3.5rem]:inline">{name}</span>
                  <span className="hidden @min-[6.5rem]:inline"> {rangeText(span)}</span>
                </span>
              );
            })}
          </div>

          {/* Um range nativo cobre tudo: dá clique, arraste, teclado e leitura de tela. */}
          <input
            type="range"
            aria-label="Lance no gráfico de vantagem"
            aria-valuetext={describe(currentPly)}
            min={0}
            max={total}
            step={1}
            value={currentPly}
            onChange={(event) => onSelectPly(event.target.valueAsNumber)}
            className="absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0 [&::-moz-range-thumb]:size-px [&::-webkit-slider-thumb]:size-px [&::-webkit-slider-thumb]:appearance-none"
          />
        </div>

        <div
          aria-hidden
          className="relative col-start-2 h-6 text-xs leading-6 text-muted tabular-nums"
        >
          {ticks.map((move) => (
            <span
              key={move.ply}
              className="absolute -translate-x-1/2"
              style={{ left: left(move.ply) }}
            >
              {moveNumber(move.fenBefore)}
            </span>
          ))}
        </div>
      </div>

      {turns.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-1 font-sans">Viradas do jogo</h3>
          <ol className="contents">
            {turns.map(({ ply, move }, index) => (
              <li key={ply} className="contents">
                <button
                  type="button"
                  onClick={() => onSelectPly(ply)}
                  aria-current={ply === currentPly || undefined}
                  className="flex min-h-9 items-center gap-2 rounded-md border border-line px-2 tabular-nums hover:bg-raised aria-[current]:border-ink aria-[current]:bg-raised"
                >
                  <span className="grid size-5 place-items-center rounded-sm bg-focus text-xs font-extrabold text-ebony">
                    <span className="sr-only">Virada </span>
                    {index + 1}
                    <span className="sr-only">: </span>
                  </span>
                  {moveLabel(move)}
                  <QualityMark quality={move.quality} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
        <p aria-hidden className="contents">
          {(['w', 'b'] as const).map((side) => (
            <span key={side} className="flex items-center gap-2.5">
              <span className={`ml-0.5 size-2 rounded-full ring-2 ${ERROR_DOT[side]}`} />
              Erro das {side === 'w' ? 'brancas' : 'pretas'}
            </span>
          ))}
        </p>
        <details className="open:basis-full">
          <summary className="w-fit py-1 underline underline-offset-4 hover:text-ink">
            Ver o gráfico em texto
          </summary>
          <ul className="my-3 grid gap-1 text-ink">
            {spans.map((span) => (
              <li key={span.from}>
                Lances {rangeText(span)}: {SPAN[span.side].sentence}
              </li>
            ))}
          </ul>
          <div
            tabIndex={0}
            role="region"
            aria-label="Avaliação lance a lance"
            className="max-h-72 overflow-auto text-ink"
          >
            <table className="w-full max-w-xl text-left tabular-nums">
              <thead className="sticky top-0 bg-ground">
                <tr>
                  {['Lance', 'Qualidade', 'Avaliação', 'Quem está melhor'].map((title) => (
                    <th key={title} scope="col" className="py-1 pr-4">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {moves.map((move) => (
                  <tr key={move.ply} className="border-t border-line">
                    <th scope="row" className="py-1 pr-4 font-normal whitespace-nowrap">
                      {moveLabel(move)}
                    </th>
                    <td className="pr-4">{QUALITY[move.quality].label}</td>
                    <td className="pr-4">{formatScore(move.scoreAfter)}</td>
                    <td>{describeScore(move.scoreAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}

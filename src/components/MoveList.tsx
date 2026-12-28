import { useEffect, useRef } from 'react';

import type { MoveReview } from '@/types';

import { figurine, moveNumber, QUALITY } from './notation';

type MoveListProps = {
  moves: MoveReview[];
  currentPly: number;
  /** Marca as viradas com o mesmo número do gráfico. */
  turningPoints?: number[];
  onSelectPly: (ply: number) => void;
};

/** Ocupa a altura do contêiner e rola por dentro. */
export function MoveList({ moves, currentPly, turningPoints = [], onSelectPly }: MoveListProps) {
  const scroller = useRef<HTMLDivElement>(null);

  // scrollIntoView rolaria a página junto; aqui só a lista se mexe.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const current = box.querySelector('[aria-current]');
    if (!current) {
      box.scrollTop = 0;
      return;
    }
    const outer = box.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    const margin = inner.height;
    if (inner.top < outer.top + margin) box.scrollTop += inner.top - outer.top - margin;
    else if (inner.bottom > outer.bottom - margin)
      box.scrollTop += inner.bottom - outer.bottom + margin;
  }, [currentPly]);

  // Agrupa pelo número do lance no FEN: a partida pode começar com as pretas.
  const rows = new Map<number, { w?: MoveReview; b?: MoveReview }>();
  for (const move of moves) {
    const number = moveNumber(move.fenBefore);
    rows.set(number, { ...rows.get(number), [move.color]: move });
  }

  const cell = (move: MoveReview | undefined) => {
    if (!move) return <span className="px-1.5 py-1.5 text-muted">…</span>;
    const { symbol, label, color } = QUALITY[move.quality];
    const turn = turningPoints.indexOf(move.ply) + 1;
    return (
      <button
        type="button"
        onClick={() => onSelectPly(move.ply)}
        aria-current={move.ply === currentPly ? 'step' : undefined}
        className="group flex min-h-9 items-center gap-1 rounded-sm px-1.5 text-left -outline-offset-2 hover:bg-raised aria-[current]:bg-ivory aria-[current]:font-semibold aria-[current]:text-ebony"
      >
        {figurine(move.san)}
        {move.quality !== 'good' && (
          <span
            role="img"
            aria-label={label}
            title={label}
            style={{ color }}
            className="rounded-sm px-0.5 font-extrabold group-aria-[current]:bg-ebony"
          >
            {symbol}
          </span>
        )}
        {turn > 0 && (
          <span
            role="img"
            aria-label={`Virada ${turn}`}
            title={`Virada ${turn} do jogo`}
            className="ml-auto grid size-5 place-items-center rounded-sm bg-focus text-xs font-extrabold text-ebony"
          >
            {turn}
          </span>
        )}
      </button>
    );
  };

  return (
    <div ref={scroller} className="relative h-full overflow-y-auto overscroll-contain">
      <ol aria-label="Lances da partida" className="grid gap-px">
        {[...rows].map(([number, { w, b }]) => (
          <li
            key={number}
            className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-x-1"
          >
            <span className="self-center text-right text-sm text-muted tabular-nums">{number}</span>
            {cell(w)}
            {b || w?.ply !== moves.length ? cell(b) : <span />}
          </li>
        ))}
      </ol>
    </div>
  );
}

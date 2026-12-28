import { figurine, moveNumber, QUALITY } from '@/components/notation';

import type { PlayedMove } from './game';

/** Lances da partida em andamento. O MoveList exige análise completa de todos os lances. */
export function PlayedMoves({ moves }: { moves: PlayedMove[] }) {
  const rows = new Map<number, { w?: PlayedMove; b?: PlayedMove }>();
  for (const move of moves) {
    const number = moveNumber(move.fenBefore);
    rows.set(number, { ...rows.get(number), [move.color]: move });
  }
  const cell = (move: PlayedMove | undefined) => {
    if (!move) return null;
    const mark = move.review && move.review.quality !== 'good' ? QUALITY[move.review.quality] : null;
    return (
      <span className={move === moves.at(-1) ? 'font-semibold' : ''}>
        {figurine(move.san)}{' '}
        {mark && (
          <span
            role="img"
            aria-label={mark.label}
            title={mark.label}
            style={{ color: mark.color }}
            className="font-extrabold"
          >
            {mark.symbol}
          </span>
        )}
      </span>
    );
  };
  return (
    // column-reverse mantém a rolagem presa ao último lance.
    <div className="flex max-h-56 flex-col-reverse overflow-y-auto overscroll-contain">
      <ol aria-label="Lances da partida">
        {[...rows].map(([number, { w, b }]) => (
          <li key={number} className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 py-1">
            <span className="text-right text-muted tabular-nums">{number}</span>
            {cell(w) ?? <span className="text-muted">…</span>}
            {cell(b)}
          </li>
        ))}
      </ol>
    </div>
  );
}

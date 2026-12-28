import { cellOf } from './boardPieces';

type ArrowProps = { from: string; to: string; color: string; flipped: boolean };

/** Seta num quadro de 8 × 8 casas. Cresce da casa de origem; use `key` para recomeçar. */
export function Arrow({ from, to, color, flipped }: ArrowProps) {
  const center = (square: string) => {
    const { col, row } = cellOf(square);
    return flipped ? { x: 7.5 - col, y: 7.5 - row } : { x: col + 0.5, y: row + 0.5 };
  };
  const [start, end] = [center(from), center(to)];
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const [tail, neck] = [0.3, length - 0.42];
  return (
    <g
      transform={`translate(${start.x} ${start.y}) rotate(${(angle * 180) / Math.PI})`}
      className="stroke-ebony [paint-order:stroke]"
      style={{ fill: color }}
      strokeWidth="0.07"
    >
      <path
        d={`M${tail}-.1H${neck + 0.02}V.1H${tail}z`}
        className="animate-[grow_180ms_var(--ease-land)]"
        style={{ transformOrigin: `${tail}px 0` }}
      />
      <path
        d={`M${neck}-.29 ${length - 0.02} 0 ${neck} .29z`}
        className="animate-[reach_180ms_var(--ease-land)]"
        style={{ '--from': `${tail - neck}px` }}
        strokeLinejoin="round"
      />
    </g>
  );
}

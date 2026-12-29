import { cellOf } from './boardPieces';

type ArrowProps = { from: string; to: string; color: string; flipped: boolean };

const TAIL = 0.3;

/**
 * Seta num quadro de 8 × 8 casas. Cresce da casa de origem; use `key` para recomeçar.
 * Salto de cavalo faz a curva do L: duas casas retas e uma de lado.
 */
export function Arrow({ from, to, color, flipped }: ArrowProps) {
  const center = (square: string) => {
    const { col, row } = cellOf(square);
    return flipped ? { x: 7.5 - col, y: 7.5 - row } : { x: col + 0.5, y: row + 0.5 };
  };
  const start = center(from);
  const [dx, dy] = [center(to).x - start.x, center(to).y - start.y];
  const knight = Math.abs(dx * dy) === 2;
  // O eixo x do desenho segue a seta; no cavalo, segue a perna comprida.
  const along = Math.abs(dx) > Math.abs(dy);
  const angle = knight ? (along ? Math.atan2(0, dx) : Math.atan2(dy, 0)) : Math.atan2(dy, dx);
  // Lado da virada, já com o desenho girado.
  const side = Math.sign(along ? dx * dy : -dx * dy);
  const reach = knight ? 2 : Math.hypot(dx, dy);
  const neck = (knight ? 1 : reach) - 0.42;

  return (
    <g
      transform={`translate(${start.x} ${start.y}) rotate(${(angle * 180) / Math.PI})${knight ? ` scale(1 ${side})` : ''}`}
      className="stroke-ebony [paint-order:stroke]"
      style={{ fill: color }}
      strokeWidth="0.07"
    >
      <path
        d={
          knight
            ? `M${TAIL}-.1H1.7A.4.4 0 0 1 2.1 .3V${neck + 0.02}H1.9V.3A.2.2 0 0 0 1.7 .1H${TAIL}z`
            : `M${TAIL}-.1H${neck + 0.02}V.1H${TAIL}z`
        }
        className="animate-[grow_180ms_var(--ease-land)]"
        style={{ transformOrigin: `${TAIL}px 0` }}
      />
      <g
        className="animate-[reach_180ms_var(--ease-land)]"
        style={{ '--from': `${TAIL - (knight ? reach : neck)}px` }}
      >
        <path
          d={`M${neck}-.29 ${neck + 0.4} 0 ${neck} .29z`}
          transform={knight ? 'translate(2) rotate(90)' : undefined}
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

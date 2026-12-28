import type { MoveQuality } from '@/types';

import { QUALITY } from './notation';

type QualityMarkProps = { quality: MoveQuality; className?: string };

/** Selo com o símbolo da qualidade; o nome vai para leitores de tela. */
export function QualityMark({ quality, className = 'size-5 text-xs' }: QualityMarkProps) {
  const { symbol, label, color } = QUALITY[quality];
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ background: color }}
      className={`inline-grid shrink-0 place-items-center rounded-full leading-none font-extrabold tracking-tighter text-ebony ${className}`}
    >
      {symbol}
    </span>
  );
}

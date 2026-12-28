import type { ReactNode } from 'react';

import { useLang } from '@/i18n';
import { isError, type MoveQuality } from '@/types';

import { QUALITY } from './notation';

// Desenhados num quadro de 24. O "?" repete o gancho da logo.
const bang = (
  <>
    <path d="M-2.3-7.6h4.6L1.2 2.6h-2.4z" />
    <circle cy="6.2" r="2.1" />
  </>
);
const query = (
  <>
    <path
      d="M-4-3.6A4 4 0 1 1 2-.2C.6.7 0 1.4 0 3"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.3"
    />
    <circle cy="6.6" r="2.1" />
  </>
);
const pair = (first: ReactNode, second: ReactNode) => (
  <>
    <g transform="translate(7.4 12) scale(.92)">
      <g className="glyph-1">{first}</g>
    </g>
    <g transform="translate(16.5 12) scale(.92)">
      {/* O giro do blunder tem o pé do "?" como eixo. */}
      <g className="glyph-2 origin-[0_6.6px]">{second}</g>
    </g>
  </>
);
const single = (glyph: ReactNode) => <g transform="translate(12 12) scale(1.15)">{glyph}</g>;

const GLYPHS: Record<MoveQuality, ReactNode> = {
  brilliant: pair(bang, bang),
  great: single(bang),
  tricky: pair(bang, query),
  best: <path d="m12 3.6 2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.9l6-.8z" />,
  good: <path d="m5 12.6 4.6 4.6L19 7.6" fill="none" stroke="currentColor" strokeWidth="3.4" />,
  book: (
    <path d="M11 7.2C9 5.8 6.5 5.3 3.5 5.5v11.8c3-.2 5.5.3 7.5 1.7zm2 0c2-1.4 4.5-1.9 7.5-1.7v11.8c-3-.2-5.5.3-7.5 1.7z" />
  ),
  inaccuracy: pair(query, bang),
  mistake: single(query),
  miss: <path d="m6.5 6.5 11 11m0-11-11 11" fill="none" stroke="currentColor" strokeWidth="3.4" />,
  blunder: pair(query, <g transform="translate(-1 0) rotate(14 0 6.6)">{query}</g>),
};

type QualityMarkProps = {
  quality: MoveQuality;
  className?: string;
  /** Só o desenho, na cor do texto: para lances comuns numa lista. */
  bare?: boolean;
};

/**
 * Selo da qualidade: redondo no que foi bem, quadrado no que foi mal, para não depender da cor.
 * O nome vai para leitores de tela.
 */
export function QualityMark({ quality, className = 'size-5', bare = false }: QualityMarkProps) {
  useLang();
  const { label, color } = QUALITY[quality];
  const shape = isError(quality) || quality === 'inaccuracy' ? 'rounded-[18%]' : 'rounded-full';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-quality={quality}
      style={bare ? undefined : { background: color }}
      className={`inline-block shrink-0 ${bare ? '' : `text-ebony ${shape}`} ${className}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="block size-full scale-90 fill-current">
        {GLYPHS[quality]}
      </svg>
    </span>
  );
}

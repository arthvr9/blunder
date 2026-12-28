import type { Color } from '@/types';

/** Pastilha de marfim ou ébano que identifica o lado. Acompanha sempre um texto. */
export function SideMark({ color }: { color: Color }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-3 shrink-0 rounded-sm ring-1 ring-edge ${color === 'w' ? 'bg-piece-white' : 'bg-ebony'}`}
    />
  );
}

import { memo, useEffect, useRef } from 'react';

import { t, useLang, type Lang } from '@/i18n';
import type { MoveQuality, MoveReview } from '@/types';

import { figurine, moveNumber, QUALITY } from './notation';
import { QualityMark } from './QualityMark';

/** Sem `quality`, o lance aparece sem marca: serve antes da análise ou com a partida em andamento. */
export type ListedMove = Pick<MoveReview, 'ply' | 'color' | 'san' | 'fenBefore'> & {
  quality?: MoveQuality | undefined;
};

type MoveListProps = {
  moves: ListedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  /** Nome da linha do ply 0; sem isto, "Resumo". */
  startLabel?: string;
};

type RowProps = {
  number: number;
  w: ListedMove | undefined;
  b: ListedMove | undefined;
  /** Lance atual, só quando ele está nesta linha. */
  current: number | null;
  /** Só para redesenhar a linha na troca de idioma. */
  lang: Lang;
};

const Row = memo(function Row({ number, w, b, current }: RowProps) {
  const cell = (move: ListedMove | undefined) => {
    if (!move) return <span className="notation px-1.5 text-sm text-muted">…</span>;
    const { quality } = move;
    const quiet = !quality || QUALITY[quality].quiet;
    return (
      <button
        type="button"
        data-ply={move.ply}
        aria-current={move.ply === current ? 'step' : undefined}
        className={`notation flex min-h-8 items-center gap-1 rounded-sm px-1 text-left text-sm xl:gap-1.5 xl:px-1.5 -outline-offset-2 hover:bg-raised aria-[current]:bg-ink aria-[current]:text-ground max-lg:min-h-10 ${quiet ? '' : 'font-bold'}`}
      >
        {figurine(move.san)}
        {quality && quality !== 'good' && (
          <QualityMark
            quality={quality}
            bare={quiet}
            className={quiet ? 'size-3 opacity-55 xl:size-3.5' : 'size-4 xl:size-[1.125rem]'}
          />
        )}
      </button>
    );
  };
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-0.5">
      <span className="notation text-right text-xs text-muted">{number}</span>
      {cell(w)}
      {b && cell(b)}
    </li>
  );
});

/** Planilha dos lances, com o resumo (ply 0) no topo. Ocupa a altura do contêiner e rola por dentro. */
export function MoveList({ moves, currentPly, onSelectPly, startLabel }: MoveListProps) {
  const lang = useLang();
  const scroller = useRef<HTMLDivElement>(null);

  // scrollIntoView rolaria a página junto; aqui só a lista se mexe.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const current = box.querySelector('[aria-current]');
    if (!current) return;
    const outer = box.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    const margin = inner.height * 2;
    if (inner.top < outer.top + margin) box.scrollTop += inner.top - outer.top - margin;
    else if (inner.bottom > outer.bottom - margin)
      box.scrollTop += inner.bottom - outer.bottom + margin;
  }, [currentPly]);

  // Agrupa pelo número do lance no FEN: a partida pode começar com as pretas.
  const rows = new Map<number, { w?: ListedMove; b?: ListedMove }>();
  for (const move of moves) {
    const number = moveNumber(move.fenBefore);
    rows.set(number, { ...rows.get(number), [move.color]: move });
  }

  return (
    <div
      ref={scroller}
      className="relative h-full overflow-x-hidden overflow-y-auto overscroll-contain"
      onClick={(event) => {
        const button = event.target instanceof Element && event.target.closest('[data-ply]');
        if (button instanceof HTMLElement) onSelectPly(Number(button.dataset.ply));
      }}
    >
      <button
        type="button"
        data-ply={0}
        aria-current={currentPly === 0 ? 'step' : undefined}
        className="mb-1 min-h-8 w-full rounded-sm px-2 text-left text-sm -outline-offset-2 hover:bg-raised aria-[current]:bg-ink aria-[current]:font-semibold aria-[current]:text-ground max-lg:min-h-10"
      >
        {startLabel ?? t('Resumo', 'Summary')}
      </button>
      <ol aria-label={t('Lances da partida', 'Game moves')}>
        {[...rows].map(([number, { w, b }]) => (
          <Row
            key={number}
            number={number}
            w={w}
            b={b}
            current={w?.ply === currentPly || b?.ply === currentPly ? currentPly : null}
            lang={lang}
          />
        ))}
      </ol>
    </div>
  );
}

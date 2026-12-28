import type { Alternative } from '@/types';

import { describeMove, figurine } from './notation';
import { describeScore, formatScore } from './score';

type AlternativesListProps = {
  alternatives: Alternative[];
  /** Alternativa fixada por clique (uci). */
  selectedUci?: string | null;
  /** Mouse ou foco sobre a linha; null ao sair. */
  onPreview?: (alternative: Alternative | null) => void;
  /** Clique ou Enter. Clicar na que já está fixada devolve null. */
  onSelect: (alternative: Alternative | null) => void;
};

export function AlternativesList({
  alternatives,
  selectedUci,
  onPreview,
  onSelect,
}: AlternativesListProps) {
  if (alternatives.length === 0) {
    return <p className="text-muted">Não há outros lances para mostrar nesta posição.</p>;
  }
  return (
    <>
      <p className="text-sm text-muted">Escolha um lance para ver a seta no tabuleiro.</p>
      <ol className="grid">
        {alternatives.map((alternative) => {
          const selected = alternative.uci === selectedUci;
          return (
            <li key={alternative.uci} className="border-t border-line first:border-t-0">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(selected ? null : alternative)}
                onPointerEnter={() => onPreview?.(alternative)}
                onPointerLeave={() => onPreview?.(null)}
                onFocus={() => onPreview?.(alternative)}
                onBlur={() => onPreview?.(null)}
                className="grid min-h-11 w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] gap-x-2 rounded-sm px-2 py-2 text-left -outline-offset-2 hover:bg-raised aria-pressed:bg-raised aria-pressed:shadow-[inset_4px_0_var(--color-best)]"
              >
                <strong className="row-span-2 text-lg">{figurine(alternative.san)}</strong>
                <span>{describeMove(alternative.san)}</span>
                <span className="tabular-nums">{formatScore(alternative.score)}</span>
                <span className="col-span-2 col-start-2 text-sm text-muted">
                  {describeScore(alternative.score)}
                </span>
                {selected && alternative.pvSan.length > 1 && (
                  <span className="col-span-2 col-start-2 mt-1 text-sm">
                    Depois: {figurine(alternative.pvSan.slice(1, 7).join(' '))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

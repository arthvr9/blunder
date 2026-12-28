import { t, useLang } from '@/i18n';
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

/** Cada linha mostra a seta no tabuleiro ao passar, e fica com ela ao clicar. */
export function AlternativesList({
  alternatives,
  selectedUci,
  onPreview,
  onSelect,
}: AlternativesListProps) {
  useLang();
  if (alternatives.length === 0) {
    return (
      <p className="text-muted">{t('Não havia outro lance.', 'There was no other move.')}</p>
    );
  }
  return (
    <ol className="-mx-2 grid">
      {alternatives.map((alternative) => {
        const selected = alternative.uci === selectedUci;
        const line = alternative.pvSan.slice(1, 5).join(' ');
        return (
          <li key={alternative.uci}>
            <button
              type="button"
              aria-pressed={selected}
              title={describeScore(alternative.score)}
              onClick={() => onSelect(selected ? null : alternative)}
              onPointerEnter={(event) => event.pointerType === 'mouse' && onPreview?.(alternative)}
              onPointerLeave={() => onPreview?.(null)}
              onFocus={() => onPreview?.(alternative)}
              onBlur={() => onPreview?.(null)}
              className="grid min-h-11 w-full lg:min-h-9 grid-cols-[4.75rem_minmax(0,1fr)_auto] content-center items-baseline gap-x-2 rounded-md px-2 py-1 text-left -outline-offset-2 hover:bg-raised aria-pressed:bg-ink aria-pressed:text-ground"
            >
              <strong className="notation">{figurine(alternative.san)}</strong>
              <span className="truncate text-sm">
                <span className="sr-only">{describeMove(alternative.san)}. </span>
                {line && t('e depois ', 'then ')}
                {figurine(line)}
              </span>
              <span className="notation text-sm">{formatScore(alternative.score)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

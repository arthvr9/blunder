import { QualityMark } from '@/components/QualityMark';
import { t, useLang } from '@/i18n';
import type { Exercise } from '@/types';

type RoundTimelineProps = {
  round: Exercise[];
  index: number;
  /** Por id: resolvido ou não. Quem ainda não foi tentado não aparece. */
  results: Record<string, boolean>;
};

/** A rodada como linha do tempo: marfim é resolvido, ébano é o que ficou para depois. */
export function RoundTimeline({ round, index, results }: RoundTimelineProps) {
  useLang();
  const solved = Object.values(results).filter(Boolean).length;
  const cell = (id: string) =>
    results[id] === undefined ? 'bg-cloth' : results[id] ? 'bg-ivory' : 'bg-ebony';
  return (
    <div className="flex items-center gap-3">
      <ol
        role="img"
        aria-label={t(
          `Exercício ${index + 1} de ${round.length}, ${solved} resolvidos`,
          `Exercise ${index + 1} of ${round.length}, ${solved} solved`,
        )}
        className="flex h-11 flex-1 gap-0.5 max-sm:h-8"
      >
        {round.map(({ id, move }, position) => (
          <li key={id} aria-hidden className="flex flex-1 flex-col gap-1">
            <span className={`grid flex-1 place-items-center ${cell(id)}`}>
              <QualityMark
                quality={move.quality}
                className={`size-5 max-sm:size-4 ${position > index ? 'opacity-45' : ''}`}
              />
            </span>
            <span className={`h-1 ${position === index ? 'bg-ink' : ''}`} />
          </li>
        ))}
      </ol>
      <span aria-hidden className="notation text-sm text-muted">
        {index + 1}/{round.length}
      </span>
    </div>
  );
}

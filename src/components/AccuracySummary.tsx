import type { Color, GameReview, MoveQuality } from '@/types';

import { QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { SideMark } from './SideMark';

type AccuracySummaryProps = {
  players: Record<Color, string>;
  accuracy: GameReview['accuracy'];
  counts: GameReview['counts'];
};

const ORDER: MoveQuality[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const SIDES: Color[] = ['w', 'b'];

export function AccuracySummary({ players, accuracy, counts }: AccuracySummaryProps) {
  return (
    <table className="w-full table-fixed border-collapse">
      <caption className="sr-only">Precisão e qualidade dos lances de cada lado</caption>
      <colgroup>
        <col className="w-[44%]" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr className="align-bottom">
          <td />
          {SIDES.map((side) => (
            <th key={side} scope="col" className="pb-1 pl-3 text-left font-semibold">
              <span className="flex items-center gap-2">
                <SideMark color={side} />
                <span className="truncate" title={players[side]}>
                  <span className="sr-only">{side === 'w' ? 'Brancas: ' : 'Pretas: '}</span>
                  {players[side]}
                </span>
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" className="py-2 text-left font-normal">
            Precisão
          </th>
          {SIDES.map((side) => (
            <td key={side} className="py-2 pl-3 text-2xl font-semibold">
              {accuracy[side].toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%
            </td>
          ))}
        </tr>
        {ORDER.map((quality) => (
          <tr key={quality} className="border-t border-line">
            <th scope="row" className="py-1.5 text-left font-normal">
              <span className="flex items-center gap-2">
                <span aria-hidden className="flex">
                  <QualityMark quality={quality} />
                </span>
                {QUALITY[quality].plural}
              </span>
            </th>
            {SIDES.map((side) => (
              <td
                key={side}
                className={`py-1.5 pl-3 tabular-nums ${counts[side][quality] === 0 ? 'text-muted' : 'font-semibold'}`}
              >
                {counts[side][quality]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

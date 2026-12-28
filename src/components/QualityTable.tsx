import { t, useLang } from '@/i18n';
import type { Color, GameReview, MoveQuality } from '@/types';

import { QUALITY } from './notation';
import { QualityMark } from './QualityMark';
import { SideMark } from './SideMark';

type QualityTableProps = { players: Record<Color, string>; counts: GameReview['counts'] };

const ORDER: MoveQuality[] = [
  'brilliant',
  'great',
  'tricky',
  'best',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];
const SIDES: Color[] = ['w', 'b'];

/** Quantos lances de cada qualidade. O que ninguém jogou não aparece. */
export function QualityTable({ players, counts }: QualityTableProps) {
  useLang();
  const shown = ORDER.filter((quality) => counts.w[quality] + counts.b[quality] > 0);
  return (
    <table className="w-full table-fixed border-collapse">
      <caption className="sr-only">{t('Qualidade dos lances', 'Move quality')}</caption>
      <colgroup>
        <col className="w-1/2 sm:w-[42%]" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr className="align-bottom text-sm">
          <td />
          {SIDES.map((side) => (
            <th key={side} scope="col" className="pb-1.5 pl-3 font-semibold">
              <span className="flex items-center justify-end gap-1.5">
                <SideMark color={side} />
                <span className="truncate" title={players[side]}>
                  {players[side]}
                </span>
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((quality) => (
          <tr key={quality} className="border-t border-line">
            <th scope="row" className="py-1 text-left font-normal">
              <span className="flex items-center gap-2.5">
                <span aria-hidden className="flex">
                  <QualityMark quality={quality} />
                </span>
                {QUALITY[quality].plural}
              </span>
            </th>
            {SIDES.map((side) => (
              <td
                key={side}
                className={`notation text-right ${counts[side][quality] === 0 ? 'text-muted' : 'font-bold'}`}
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

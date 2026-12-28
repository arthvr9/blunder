import { t, useLang } from '@/i18n';
import type { GameReview } from '@/types';

import { spanRange } from './AdvantageChart';
import { moveLabel, QUALITY } from './notation';
import { describeScore, formatScore } from './score';

/** O gráfico em palavras e números, para quem não enxerga ou não gosta de gráfico. */
export function GameInText({ review }: { review: Pick<GameReview, 'moves' | 'spans'> }) {
  useLang();
  const { moves, spans } = review;
  const sides = {
    w: t('brancas melhor', 'white was better'),
    b: t('pretas melhor', 'black was better'),
    equal: t('jogo equilibrado', 'about even'),
  };
  const headers = [
    t('Lance', 'Move'),
    t('Qualidade', 'Quality'),
    t('Avaliação', 'Evaluation'),
    t('Quem está melhor', 'Who’s better'),
  ];
  return (
    <details>
      <summary className="w-fit py-1 underline decoration-edge underline-offset-4 hover:decoration-ink">
        {t('A partida em texto', 'The game as text')}
      </summary>
      <ul className="my-3 grid gap-1">
        {spans.map((span) => (
          <li key={span.from}>
            {t('Lances', 'Moves')} {spanRange(moves, span)}: {sides[span.side]}
          </li>
        ))}
      </ul>
      <div
        tabIndex={0}
        role="region"
        aria-label={t('Avaliação lance a lance', 'Evaluation move by move')}
        className="max-h-72 overflow-auto"
      >
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-ground">
            <tr>
              {headers.map((title) => (
                <th key={title} scope="col" className="py-1 pr-4">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {moves.map((move) => (
              <tr key={move.ply} className="border-t border-line">
                <th scope="row" className="notation py-1 pr-4 font-normal whitespace-nowrap">
                  {moveLabel(move)}
                </th>
                <td className="pr-4">{QUALITY[move.quality].label}</td>
                <td className="notation pr-4">{formatScore(move.scoreAfter)}</td>
                <td>{describeScore(move.scoreAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

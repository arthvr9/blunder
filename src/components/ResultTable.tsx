import { t, useLang } from '@/i18n';
import type { Color, Game, GameReview } from '@/types';

import { SideMark } from './SideMark';

type ResultTableProps = {
  game: Game;
  /** null enquanto a análise não sai. */
  review: Pick<GameReview, 'accuracy' | 'rating'> | null;
};

const POINTS: Record<Game['result'], Record<Color, string>> = {
  '1-0': { w: '1', b: '0' },
  '0-1': { w: '0', b: '1' },
  '1/2-1/2': { w: '½', b: '½' },
  '*': { w: '', b: '' },
};

/** Cabeçalho da planilha: quem jogou, com que rating, e com que força jogou esta partida. */
export function ResultTable({ game, review }: ResultTableProps) {
  useLang();
  const number = 'notation pl-3 text-right align-baseline';
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">{t('Resultado', 'Result')}</caption>
      <thead className="text-xs text-muted [&_th]:pb-0.5 [&_th]:font-normal">
        <tr className="align-bottom">
          <th scope="col">
            <span className="sr-only">{t('Jogador', 'Player')}</span>
          </th>
          <th scope="col" className="pl-3 text-right">
            Rating
          </th>
          <th scope="col" className="pl-3 text-right sm:whitespace-nowrap">
            {t('Rating estimado', 'Estimated rating')}
          </th>
          <th scope="col" className="pl-3 text-right">
            {t('Precisão', 'Accuracy')}
          </th>
          <th scope="col">
            <span className="sr-only">{t('Resultado', 'Result')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {(['w', 'b'] as const).map((side) => {
          const player = side === 'w' ? game.white : game.black;
          const estimate = review?.rating[side];
          return (
            <tr key={side} className="border-t border-line [&>*]:py-1">
              <th scope="row" className="w-full max-w-0 text-left font-semibold">
                <span className="flex items-center gap-2">
                  <SideMark color={side} />
                  <span className="truncate" title={player.username}>
                    <span className="sr-only">
                      {side === 'w' ? t('Brancas: ', 'White: ') : t('Pretas: ', 'Black: ')}
                    </span>
                    {player.username}
                  </span>
                </span>
              </th>
              <td className={`${number} text-sm text-muted`}>{player.rating ?? '–'}</td>
              <td
                className={`${number} whitespace-nowrap`}
                title={estimate || !review ? undefined : t('Partida curta demais', 'Game too short')}
              >
                {estimate ? (
                  <>
                    <strong>{estimate.value}</strong>{' '}
                    <span className="text-xs text-muted max-sm:block">
                      {estimate.low}–{estimate.high}
                    </span>
                  </>
                ) : (
                  '–'
                )}
              </td>
              <td className={number}>{review ? `${Math.round(review.accuracy[side])}%` : '–'}</td>
              <td className={`${number} text-xl font-bold`}>{POINTS[game.result][side]}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

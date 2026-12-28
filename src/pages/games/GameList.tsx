import { useState } from 'react';

import { GameRow, ROW_COLUMNS, type GameStatus } from '@/components/GameRow';
import { Button } from '@/components/ui/Button';
import { getLocale, t, useLang } from '@/i18n';
import type { Game } from '@/types';

const PAGE = 40;

type GameListProps = {
  games: Game[];
  username: string | null;
  statusOf: (game: Game) => GameStatus;
  onOpen: (game: Game) => void;
};

function dayName(day: Date): string {
  const thisYear = day.getFullYear() === new Date().getFullYear();
  return day.toLocaleDateString(getLocale(), {
    ...(thisYear ? { weekday: 'short' } : { year: 'numeric' }),
    day: 'numeric',
    month: 'short',
  });
}

/** Partidas agrupadas por dia, com a data na margem. `games` vem da mais recente à mais antiga. */
export function GameList({ games, username, statusOf, onOpen }: GameListProps) {
  useLang();
  const [limit, setLimit] = useState(PAGE);
  const hidden = games.length - limit;
  const days = new Map<string, Game[]>();
  for (const game of games.slice(0, limit)) {
    const key = new Date(game.endTime).toDateString();
    days.set(key, [...(days.get(key) ?? []), game]);
  }
  const hasNumbers = games.some((game) => {
    const status = statusOf(game);
    return status.type === 'reviewed' && status.accuracy !== null;
  });
  return (
    <>
      {hasNumbers && (
        // Cada linha já diz o nome dos números para leitores de tela.
        <div aria-hidden className="pb-1 @3xl:pl-34">
          <div className={`${ROW_COLUMNS} items-end text-right text-xs text-muted`}>
            <span className="-col-start-3">{t('Rating estimado', 'Estimated rating')}</span>
            <span>{t('Precisão', 'Accuracy')}</span>
          </div>
        </div>
      )}
      {[...days].map(([key, played]) => (
        <section
          key={key}
          className="border-t border-edge pb-3 first:border-t-0 last:pb-0 @3xl:grid @3xl:grid-cols-[8.5rem_minmax(0,1fr)]"
        >
          <h2 className="pt-2.5 pb-1 font-sans text-sm font-semibold @3xl:sticky @3xl:top-0 @3xl:self-start @3xl:px-2 @3xl:pt-3">
            <time dateTime={new Date(key).toLocaleDateString('sv')}>{dayName(new Date(key))}</time>
          </h2>
          <ul className="divide-y divide-line">
            {played.map((game) => (
              <li key={game.id}>
                <GameRow game={game} username={username} status={statusOf(game)} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {hidden > 0 && (
        <div className="border-t border-edge pt-4 text-center">
          <Button onClick={() => setLimit(limit + PAGE)}>
            {t(`Mostrar mais (${hidden})`, `Show more (${hidden})`)}
          </Button>
        </div>
      )}
    </>
  );
}

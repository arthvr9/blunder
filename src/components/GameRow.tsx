import { Link } from 'react-router-dom';

import { getLocale, t, useLang } from '@/i18n';
import type { Color, Game, RatingEstimate, TimeClass } from '@/types';

import { SideMark } from './SideMark';

export type GameStatus =
  | { type: 'new' }
  | { type: 'analyzing'; done: number; total: number }
  /** Analisada numa versão antiga: precisa ser refeita. */
  | { type: 'outdated' }
  | { type: 'reviewed'; accuracy: number | null; rating?: RatingEstimate | null };

type GameRowProps = {
  game: Game;
  status: GameStatus;
  /** Usuário do chess.com: a linha mostra só o adversário e o ponto do usuário. */
  username?: string | null;
  /** Roda antes de abrir /partida/:id, por exemplo para salvar a partida. */
  onOpen?: (game: Game) => void;
};

/** Colunas da linha e do cabeçalho da lista. Medem o contêiner (`@container`), não a janela. */
export const ROW_COLUMNS =
  'grid gap-x-2 -mx-1 px-1 @3xl:mx-0 grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_3.25rem] @3xl:gap-x-3 @3xl:px-2 @3xl:grid-cols-[1.25rem_minmax(11rem,1fr)_minmax(0,1.3fr)_7.5rem_4.5rem_4rem]';

/** "180+2" vira "Blitz 3+2"; "600" vira "Rápida 10 min". Correspondência fica só com o nome. */
function pace(game: Game): string {
  const names: Record<TimeClass, string> = {
    bullet: 'Bullet',
    blitz: 'Blitz',
    rapid: t('Rápida', 'Rapid'),
    daily: t('Correspondência', 'Daily'),
  };
  const name = game.timeClass ? names[game.timeClass] : '';
  const match = game.timeControl?.match(/^(\d+)(?:\+(\d+))?$/);
  if (!match) return name;
  const base = (Number(match[1]) / 60).toLocaleString(getLocale(), { maximumFractionDigits: 1 });
  return `${name} ${match[2] ? `${base}+${match[2]}` : `${base} min`}`.trim();
}

function Result({ game, side }: { game: Game; side: Color | null }) {
  if (!side) return <span />; // o placar vai ao lado dos dois nomes
  if (game.result === '*') return <span className="text-center text-muted">–</span>;
  const won = game.result === (side === 'w' ? '1-0' : '0-1');
  const [point, name] =
    game.result === '1/2-1/2'
      ? ['½', t('Empate', 'Draw')]
      : won
        ? ['1', t('Vitória', 'Win')]
        : ['0', t('Derrota', 'Loss')];
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={`notation text-center text-lg ${won ? 'font-bold' : 'text-muted'}`}
    >
      {point}
    </span>
  );
}

function Status({ status }: { status: GameStatus }) {
  if (status.type === 'reviewed' && status.accuracy !== null) {
    return (
      <>
        <span className="notation text-right font-bold">
          <span className="sr-only">{t('Rating estimado: ', 'Estimated rating: ')}</span>
          {status.rating?.value ?? '–'}
        </span>
        <span className="notation text-right">
          <span className="sr-only">{t('Precisão: ', 'Accuracy: ')}</span>
          {Math.round(status.accuracy)}%
        </span>
      </>
    );
  }
  if (status.type === 'analyzing' && status.total > 0) {
    return (
      <span className="relative col-span-2 block h-4 overflow-hidden rounded-sm bg-line">
        <span className="sr-only">
          {t('Analisando', 'Analyzing')} {status.done} {t('de', 'of')} {status.total}
        </span>
        <span
          className="absolute inset-0 origin-left bg-ink transition-transform duration-250 ease-land"
          style={{ transform: `scaleX(${status.done / status.total})` }}
        />
      </span>
    );
  }
  const label = {
    new: t('Analisar', 'Analyze'),
    outdated: t('Atualizar', 'Update'),
    analyzing: t('Na fila', 'Queued'),
    reviewed: t('Ver análise', 'See analysis'),
  }[status.type];
  return (
    <span className="col-span-2 text-right text-sm text-muted decoration-edge underline-offset-4 group-hover:text-ink group-hover:underline">
      {label}
    </span>
  );
}

/** Uma partida por linha, como numa tabela de torneio. */
export function GameRow({ game, status, username, onOpen }: GameRowProps) {
  useLang();
  const name = username?.toLowerCase();
  const side =
    game.white.username.toLowerCase() === name
      ? 'w'
      : game.black.username.toLowerCase() === name
        ? 'b'
        : null;
  const players = [
    { color: 'w' as const, player: game.white },
    { color: 'b' as const, player: game.black },
  ].filter(({ color }) => color !== side);
  return (
    <Link
      to={`/partida/${game.id}`}
      viewTransition
      onClick={() => onOpen?.(game)}
      className={`group ${ROW_COLUMNS} min-h-11 items-center py-1.5 -outline-offset-2 hover:bg-raised`}
    >
      <Result game={game} side={side} />
      <span className="flex min-w-0 items-center gap-x-4">
        {players.map(({ color, player }) => (
          <span key={color} className="flex min-w-0 items-baseline gap-2">
            <SideMark color={color} />
            <span className="truncate font-semibold">
              <span className="sr-only">
                {color === 'w' ? t('Brancas: ', 'White: ') : t('Pretas: ', 'Black: ')}
              </span>
              {player.username}
            </span>
            <span className="notation text-sm text-muted">{player.rating}</span>
          </span>
        ))}
        {!side && game.result !== '*' && (
          <span className="notation shrink-0 text-sm font-bold">
            {game.result.replaceAll('1/2', '½')}
          </span>
        )}
      </span>
      {/* No estreito, ritmo e abertura dividem a segunda linha; no largo, cada um tem a sua coluna. */}
      <span className="col-span-3 col-start-2 row-start-2 flex gap-x-3 text-sm text-muted @3xl:contents">
        <span className="order-last truncate @3xl:order-none">
          {game.opening ?? t('Abertura não identificada', 'Unknown opening')}
        </span>
        <span className="shrink-0">{pace(game)}</span>
      </span>
      <Status status={status} />
    </Link>
  );
}

import { Link } from 'react-router-dom';

import type { Color, Game, TimeClass } from '@/types';

import { SideMark } from './SideMark';

export type GameStatus =
  | { type: 'new' }
  | { type: 'analyzing'; done: number; total: number }
  | { type: 'reviewed'; accuracy: number | null };

type GameRowProps = {
  game: Game;
  status: GameStatus;
  /** Usuário do chess.com, para dizer vitória ou derrota. */
  username?: string | null;
  /** Roda antes de abrir /partida/:id, por exemplo para salvar a partida. */
  onOpen?: (game: Game) => void;
};

const TIME_CLASS: Record<TimeClass, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rápida',
  daily: 'Correspondência',
};

const date = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

const POINTS: Record<Game['result'], Record<Color, string>> = {
  '1-0': { w: '1', b: '0' },
  '0-1': { w: '0', b: '1' },
  '1/2-1/2': { w: '½', b: '½' },
  '*': { w: '–', b: '–' },
};

/** "180+2" vira "3+2"; "600" vira "10 min". Correspondência fica só com o nome. */
function pace(game: Game): string {
  const name = game.timeClass ? TIME_CLASS[game.timeClass] : '';
  const match = game.timeControl?.match(/^(\d+)(?:\+(\d+))?$/);
  if (!match) return name;
  const base = (Number(match[1]) / 60).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return `${name} ${match[2] ? `${base}+${match[2]}` : `${base} min`}`.trim();
}

function outcome(game: Game, username?: string | null): string | null {
  const name = username?.toLowerCase();
  const side = (['w', 'b'] as const).find(
    (color) => (color === 'w' ? game.white : game.black).username.toLowerCase() === name,
  );
  if (!side || game.result === '*') return null;
  if (game.result === '1/2-1/2') return 'Empate';
  return POINTS[game.result][side] === '1' ? 'Vitória' : 'Derrota';
}

function statusText(status: GameStatus): string {
  if (status.type === 'new') return 'Analisar';
  if (status.type === 'analyzing' && status.total === 0) return 'Na fila';
  if (status.type === 'analyzing') return `Analisando ${status.done} de ${status.total}`;
  return status.accuracy === null ? 'Ver análise' : `Precisão ${Math.round(status.accuracy)}%`;
}

export function GameRow({ game, status, username, onOpen }: GameRowProps) {
  const result = outcome(game, username);
  return (
    <Link
      to={`/partida/${game.id}`}
      onClick={() => onOpen?.(game)}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 rounded-sm px-3 py-3 -outline-offset-2 hover:bg-raised md:grid-cols-[minmax(12rem,1.1fr)_6rem_minmax(0,1.3fr)_9rem_10rem]"
    >
      <span className="grid gap-0.5">
        {(['w', 'b'] as const).map((color) => {
          const player = color === 'w' ? game.white : game.black;
          const points = POINTS[game.result][color];
          return (
            <span
              key={color}
              className={`grid grid-cols-[auto_minmax(0,auto)_1fr_auto] items-center gap-2 ${points === '0' ? 'text-muted' : 'font-semibold'}`}
            >
              <SideMark color={color} />
              <span className="truncate">
                <span className="sr-only">{color === 'w' ? 'Brancas: ' : 'Pretas: '}</span>
                {player.username}
              </span>
              <span className="text-sm font-normal text-muted tabular-nums">{player.rating}</span>
              <span className="w-4 text-right tabular-nums">{points}</span>
            </span>
          );
        })}
      </span>
      <span className="text-right font-semibold md:text-left">{result}</span>
      <span className="truncate text-sm md:text-base">
        {game.opening ?? 'Abertura não identificada'}
      </span>
      <span className="grid text-right text-sm text-muted md:text-left">
        <span>{pace(game)}</span>
        <time dateTime={new Date(game.endTime).toISOString()}>{date.format(game.endTime)}</time>
      </span>
      <span className="col-span-2 text-sm md:col-span-1 md:text-right">
        <span className={status.type === 'new' ? 'font-semibold underline underline-offset-4' : ''}>
          {statusText(status)}
        </span>
        {status.type === 'analyzing' && (
          <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-sm bg-sunken">
            <span
              className="block h-full bg-ivory"
              style={{ width: `${(status.done / (status.total || 1)) * 100}%` }}
            />
          </span>
        )}
      </span>
    </Link>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Board } from '@/components/Board';
import { buttonClass } from '@/components/ui/Button';
import { listExercises } from '@/data';
import { t, useLang } from '@/i18n';
import type { Game, GameReview } from '@/types';

import { MOTIF_NAME, playedBy, pointsOf, weakSpot } from '../progress/stats';
import { sideOf } from '../review/side';

type NextStepProps = {
  username: string;
  /** A partida mais recente; undefined enquanto ela não chega. */
  latest: Game | undefined;
  reviewed: { game: Game; review: GameReview }[];
  onOpen: (game: Game) => void;
};

function headline(game: Game, username: string): string {
  const side = sideOf(game, username);
  if (!side) return `${game.white.username} × ${game.black.username}`;
  const opponent = (side === 'w' ? game.black : game.white).username;
  const points = pointsOf(game, side);
  if (points === 1) return t(`Você ganhou de ${opponent}`, `You beat ${opponent}`);
  if (points === 0) return t(`Você perdeu para ${opponent}`, `You lost to ${opponent}`);
  if (points === null) return t(`Você contra ${opponent}`, `You vs. ${opponent}`);
  return t(`Você empatou com ${opponent}`, `You drew with ${opponent}`);
}

function Part({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="flex gap-x-4 gap-y-1.5 border-line max-sm:items-center max-sm:justify-between max-sm:border-t max-sm:pt-4 sm:flex-col sm:items-start sm:border-l sm:pl-6">
      <div className="grid gap-1.5">
        <h2 className="font-sans text-sm font-semibold text-muted">{title}</h2>
        {children}
      </div>
      {action && <div className="shrink-0 sm:mt-auto sm:pt-2">{action}</div>}
    </div>
  );
}

/** O topo do início: a última partida, os erros por treinar e o que mais se repete. */
export function NextStep({ username, latest, reviewed, onOpen }: NextStepProps) {
  useLang();
  const [now] = useState(Date.now);
  // Sob ['exercises'], para ser relido quando uma análise ou tentativa termina.
  const exercises = useQuery({
    queryKey: ['exercises', 'pending', username],
    queryFn: async () =>
      (await listExercises(username)).filter(({ progress }) => progress.solvedAt === null).length,
    networkMode: 'always',
  });
  const end = useMemo(() => {
    if (!latest) return null;
    const chess = new Chess();
    chess.loadPgn(latest.pgn);
    const move = chess.history({ verbose: true }).at(-1);
    return { fen: chess.fen(), move: move ?? null };
  }, [latest]);

  const isReviewed = latest && reviewed.some(({ game }) => game.id === latest.id);
  const pending = exercises.data ?? 0;
  const weak = weakSpot(playedBy(username, reviewed), now);

  return (
    <section
      aria-label={t('Por onde começar', 'Where to start')}
      className="grid min-h-48 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.2fr)]"
    >
      {latest && end && (
        <div className="flex min-w-0 gap-4 sm:max-lg:col-span-2">
          <Link
            to={`/partida/${latest.id}`}
            viewTransition
            tabIndex={-1}
            aria-hidden
            onClick={() => onOpen(latest)}
            className="w-36 shrink-0 sm:w-44"
          >
            <Board
              silent
              fen={end.fen}
              orientation={sideOf(latest, username) ?? 'w'}
              lastMove={end.move}
            />
          </Link>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <h2 className="font-sans text-sm font-semibold text-muted">
              {t('Sua última partida', 'Your last game')}
            </h2>
            <p className="notation text-xl font-bold wrap-anywhere">{headline(latest, username)}</p>
            <p className="line-clamp-2 text-sm text-muted">{latest.opening}</p>
            <div className="mt-auto pt-2 pb-5">
              <Link
                to={`/partida/${latest.id}`}
                viewTransition
                onClick={() => onOpen(latest)}
                className={buttonClass(isReviewed ? 'secondary' : 'primary')}
              >
                {isReviewed ? t('Rever a análise', 'Review it again') : t('Analisar', 'Analyze')}
              </Link>
            </div>
          </div>
        </div>
      )}
      <Part
        title={t('Para treinar', 'To practice')}
        action={
          pending > 0 && (
            <Link
              to="/treino"
              viewTransition
              className={buttonClass(isReviewed ? 'primary' : 'secondary')}
            >
              {t('Treinar', 'Practice')}
            </Link>
          )
        }
      >
        <p className="notation text-xl font-bold">
          {pending === 0
            ? t('Nenhum erro na fila', 'No mistakes waiting')
            : pending === 1
              ? t('1 erro seu', '1 of your mistakes')
              : t(`${pending} erros seus`, `${pending} of your mistakes`)}
        </p>
        <p className="text-sm text-muted">
          {pending === 0
            ? t(
                'Eles aparecem aqui quando você analisa uma partida.',
                'They show up here when you analyze a game.',
              )
            : t('Ache o lance certo em cada um.', 'Find the right move in each one.')}
        </p>
      </Part>
      <Part
        title={
          weak?.thisWeek
            ? t('Ponto fraco da semana', 'Weak spot this week')
            : t('Ponto fraco', 'Weak spot')
        }
        action={
          weak && (
            <Link to="/progresso" viewTransition className={buttonClass()}>
              {t('Ver progresso', 'See progress')}
            </Link>
          )
        }
      >
        <p className="notation text-xl font-bold">
          {weak
            ? t(MOTIF_NAME[weak.habit.motif])
            : t('Ainda não dá para dizer', 'Too early to tell')}
        </p>
        <p className="text-sm text-muted">
          {!weak
            ? t('Analise mais partidas para descobrir.', 'Analyze more games to find out.')
            : weak.games === 1
              ? t('Na partida que você analisou.', 'In the game you analyzed.')
              : weak.thisWeek
                ? t(
                    `Em ${weak.habit.games} das ${weak.games} partidas analisadas da semana.`,
                    `In ${weak.habit.games} of this week’s ${weak.games} analyzed games.`,
                  )
                : t(
                    `Em ${weak.habit.games} das últimas ${weak.games} analisadas.`,
                    `In ${weak.habit.games} of the last ${weak.games} analyzed.`,
                  )}
        </p>
      </Part>
    </section>
  );
}

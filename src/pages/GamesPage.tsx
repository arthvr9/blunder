import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { GameRow, type GameStatus } from '@/components/GameRow';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { Progress } from '@/components/ui/Progress';
import { Select } from '@/components/ui/Select';
import {
  fetchGames,
  fetchMonths,
  gameFromPgn,
  getSettings,
  listReviewedGames,
  saveGame,
  saveSettings,
} from '@/data';
import type { Game } from '@/types';

import { cancelAnalysis, enqueue, useAnalysisQueue } from './review/queue';
import { sideOf } from './review/side';

const PAGE = 20;
const BATCH = 10;
const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return MONTH.format(new Date(year ?? 0, (number ?? 1) - 1));
}
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function GamesPage() {
  const client = useQueryClient();
  const queue = useAnalysisQueue();
  const [params, setParams] = useSearchParams();
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    networkMode: 'always',
  });
  const username = settings.data?.username ?? null;
  const months = useQuery({
    queryKey: ['months', username],
    queryFn: username ? () => fetchMonths(username) : skipToken,
    staleTime: 60_000,
    networkMode: 'always', // sem internet, mostra o erro em vez de esperar calado
  });
  const month = months.data?.find((name) => name === params.get('mes')) ?? months.data?.[0];
  const games = useQuery({
    queryKey: ['games', username, month],
    queryFn: username && month ? () => fetchGames(username, month) : skipToken,
    staleTime: 60_000,
    networkMode: 'always',
  });
  const reviewed = useQuery({
    queryKey: ['reviewed'],
    queryFn: listReviewedGames,
    networkMode: 'always',
  });
  const reviews = new Map(reviewed.data?.map(({ review }) => [review.gameId, review]));
  const showReviewed = params.get('ver') === 'analisadas' && reviews.size > 0;

  const statusOf = (game: Game): GameStatus => {
    const job = queue.jobs.find((queued) => queued.game.id === game.id);
    if (job) return { type: 'analyzing', done: job.done, total: job.total };
    const review = reviews.get(game.id);
    if (!review) return { type: 'new' };
    const side = sideOf(game, username);
    return { type: 'reviewed', accuracy: side && review.accuracy[side] };
  };
  const listProps = {
    username,
    statusOf,
    onOpen: (game: Game) => {
      client.setQueryData(['game', game.id], game);
      void saveGame(game);
    },
  };

  if (settings.isError) {
    return (
      <Notice kind="error" title="Não foi possível abrir os dados salvos">
        O navegador bloqueou o armazenamento local. Uma janela anônima pode causar isso.
      </Notice>
    );
  }
  if (!settings.data) return <title>Partidas | Blunder</title>;

  return (
    <div className="grid gap-8">
      <title>Partidas | Blunder</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl">{username ? 'Suas partidas' : 'Reveja suas partidas'}</h1>
        <PastePgn />
      </div>

      {!username && (
        <p className="max-w-prose text-lg">
          Digite seu usuário do chess.com. Suas partidas aparecem aqui, e cada análise mostra onde
          você errou, o que dava para jogar e quem estava melhor em cada momento.
        </p>
      )}
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,36rem)_14rem]">
        <UserForm username={username} />
        {month && months.data && (
          <Select
            label="Mês"
            value={month}
            options={months.data.map((value) => ({ value, label: monthName(value) }))}
            onChange={(event) => setParams({ mes: event.target.value }, { replace: true })}
          />
        )}
      </div>

      <QueuePanel depth={settings.data.depth} />

      {reviews.size > 0 && (
        <div role="group" aria-label="Partidas a mostrar" className="flex border-b border-line">
          {[
            { label: 'Do chess.com', shown: !showReviewed, view: '' },
            { label: `Já analisadas (${reviews.size})`, shown: showReviewed, view: 'analisadas' },
          ].map(({ label, shown, view }) => (
            <button
              key={label}
              type="button"
              aria-pressed={shown}
              onClick={() =>
                setParams(
                  { ...(month && { mes: month }), ...(view && { ver: view }) },
                  { replace: true, preventScrollReset: true },
                )
              }
              className="-mb-px min-h-11 border-b-4 border-transparent px-4 font-semibold text-muted -outline-offset-2 hover:text-ink aria-pressed:border-ivory aria-pressed:text-ink"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {showReviewed ? (
        <GameList games={reviewed.data?.map(({ game }) => game) ?? []} {...listProps} />
      ) : !username ? null : months.isLoadingError ? (
        <Notice
          kind="error"
          title="Não foi possível buscar seus meses"
          action={<Button onClick={() => void months.refetch()}>Tentar de novo</Button>}
        >
          {messageOf(months.error)}
        </Notice>
      ) : months.data?.length === 0 ? (
        <Notice kind="empty" title="Nenhuma partida no chess.com">
          {username} ainda não terminou nenhuma partida. Jogue uma e busque de novo, ou cole um PGN.
        </Notice>
      ) : games.isLoadingError ? (
        <Notice
          kind="error"
          title="Não foi possível buscar as partidas"
          action={<Button onClick={() => void games.refetch()}>Tentar de novo</Button>}
        >
          {messageOf(games.error)}
        </Notice>
      ) : !games.data || !month ? (
        <Notice
          kind="loading"
          title={month ? `Buscando partidas de ${monthName(month)}` : 'Buscando seus meses'}
        />
      ) : (
        <>
          {games.data.games.length === 0 ? (
            <Notice kind="empty" title={`Nenhuma partida para analisar em ${monthName(month)}`}>
              Escolha outro mês na lista acima.
            </Notice>
          ) : (
            <>
              {queue.jobs.length === 0 && reviewed.data && (
                <Batch
                  pending={games.data.games.filter(
                    ({ id }) => !reviews.has(id) && !(id in queue.errors),
                  )}
                  depth={settings.data.depth}
                />
              )}
              <GameList key={`${username} ${month}`} games={games.data.games} {...listProps} />
            </>
          )}
          {games.data.skipped > 0 && (
            <Notice
              kind="info"
              title={plural(games.data.skipped, 'partida ignorada', 'partidas ignoradas')}
            >
              Variantes, como Chess960, e partidas sem nenhum lance não são analisadas.
            </Notice>
          )}
        </>
      )}
    </div>
  );
}

function UserForm({ username }: { username: string | null }) {
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('username')).trim();
    if (!name) return setError('Digite seu usuário do chess.com.');
    setError(null);
    setSearching(true);
    try {
      // Só lembra o usuário depois que o chess.com confirma que ele existe.
      await client.fetchQuery({
        queryKey: ['months', name],
        queryFn: () => fetchMonths(name),
        networkMode: 'always',
      });
      client.setQueryData(['settings'], await saveSettings({ username: name }));
      void client.invalidateQueries({ queryKey: ['games', name] });
    } catch (problem) {
      setError(messageOf(problem));
    } finally {
      setSearching(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_auto]"
    >
      <Field
        label="Usuário do chess.com"
        name="username"
        defaultValue={username ?? ''}
        error={error}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Button type="submit" variant="primary" disabled={searching} className="sm:mt-[1.95rem]">
        {searching ? 'Buscando…' : 'Buscar partidas'}
      </Button>
    </form>
  );
}

function PastePgn() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const game = gameFromPgn(String(new FormData(event.currentTarget).get('pgn')));
      await saveGame(game);
      client.setQueryData(['game', game.id], game);
      await navigate(`/partida/${game.id}`);
    } catch (problem) {
      setError(messageOf(problem));
    }
  };

  return (
    <>
      <Button
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Colar PGN
      </Button>
      <Dialog open={open} title="Analisar um PGN" onClose={() => setOpen(false)}>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <Field
            label="PGN da partida"
            name="pgn"
            multiline
            rows={8}
            placeholder="1. e4 e5 2. Nf3 …"
            hint="PGN é o texto com os lances. No chess.com, ele fica em Compartilhar."
            error={error}
            spellCheck={false}
          />
          <Button type="submit" variant="primary">
            Analisar partida
          </Button>
        </form>
      </Dialog>
    </>
  );
}

function QueuePanel({ depth }: { depth: number }) {
  const { jobs, finished, errors } = useAnalysisQueue();
  const [job] = jobs;
  const failed = Object.values(errors);
  return (
    <>
      {job && (
        <section aria-label="Análise em andamento" className="grid max-w-3xl gap-3">
          <Progress
            label={`${jobs.length + finished > 1 ? `Partida ${finished + 1} de ${jobs.length + finished}: ` : 'Analisando '}${job.game.white.username} × ${job.game.black.username}`}
            done={job.done}
            total={job.total}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button onClick={() => cancelAnalysis()}>
              {jobs.length > 1 ? 'Cancelar as que faltam' : 'Cancelar análise'}
            </Button>
            <p className="text-sm text-muted">
              Você pode usar as outras telas enquanto isso. Só não feche nem recarregue a página.
            </p>
          </div>
        </section>
      )}
      {failed.length > 0 && (
        <Notice
          kind="error"
          title={plural(failed.length, 'análise não terminou', 'análises não terminaram')}
          action={
            <Button
              onClick={() =>
                enqueue(
                  failed.map(({ game }) => game),
                  depth,
                )
              }
            >
              Tentar de novo
            </Button>
          }
        >
          <ul>
            {[...new Set(failed.map(({ message }) => message))].map((message) => (
              <li key={message}>
                <strong className="text-ink">
                  {failed
                    .filter((other) => other.message === message)
                    .map(({ game }) => `${game.white.username} × ${game.black.username}`)
                    .join(', ')}
                  :
                </strong>{' '}
                {message}
              </li>
            ))}
          </ul>
        </Notice>
      )}
    </>
  );
}

function Batch({ pending, depth }: { pending: Game[]; depth: number }) {
  const next = pending.slice(0, BATCH);
  if (next.length === 0) {
    return <p className="text-muted">Todas as partidas deste mês já foram analisadas.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Button onClick={() => enqueue(next, depth)}>
        {next.length === 1 ? 'Analisar a partida que falta' : `Analisar ${next.length} partidas`}
      </Button>
      <p className="max-w-prose text-sm text-muted">
        São as mais recentes do mês ainda sem análise, uma de cada vez. Leva alguns minutos. Os
        erros que você cometeu nelas viram exercícios no Treino.
      </p>
    </div>
  );
}

type GameListProps = {
  games: Game[];
  username: string | null;
  statusOf: (game: Game) => GameStatus;
  onOpen: (game: Game) => void;
};

function GameList({ games, username, statusOf, onOpen }: GameListProps) {
  const [limit, setLimit] = useState(PAGE);
  const hidden = games.length - limit;
  return (
    <div className="grid justify-items-center gap-4">
      <ul className="w-full divide-y divide-line border-y border-line">
        {games.slice(0, limit).map((game) => (
          <li key={game.id}>
            <GameRow game={game} username={username} status={statusOf(game)} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button onClick={() => setLimit(limit + PAGE)}>
          Mostrar mais ({hidden} {hidden === 1 ? 'restante' : 'restantes'})
        </Button>
      )}
    </div>
  );
}

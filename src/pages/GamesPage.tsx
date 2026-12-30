import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';

import type { GameStatus } from '@/components/GameRow';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Select } from '@/components/ui/Select';
import {
  fetchGames,
  fetchMonths,
  getSettings,
  listOutdatedGames,
  listReviewedGames,
  saveGame,
} from '@/data';
import { errorText, getLocale, t, useLang } from '@/i18n';
import type { Game } from '@/types';

import { ChangeUser } from './games/ChangeUser';
import { FirstVisit } from './games/FirstVisit';
import { GameList } from './games/GameList';
import { NextStep } from './games/NextStep';
import { PastePgn } from './games/PastePgn';
import { QueuePanel } from './games/QueuePanel';
import { UserForm } from './games/UserForm';
import { cancelAnalysis, enqueue, useAnalysisQueue } from './review/queue';
import { sideOf } from './review/side';

const BATCH = 10;
/** Valor de ?mes= que mostra tudo o que já foi analisado neste navegador. */
const ANALYZED = 'analisadas';

function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(year ?? 0, (number ?? 1) - 1).toLocaleDateString(getLocale(), {
    month: 'long',
    year: 'numeric',
  });
}

/** "14 vitórias, 2 empates, 24 derrotas"; vazio quando o usuário não jogou nenhuma. */
function record(games: Game[], username: string | null): string {
  const count = { won: 0, drawn: 0, lost: 0 };
  for (const game of games) {
    const side = sideOf(game, username);
    if (!side || game.result === '*') continue;
    const won = side === 'w' ? '1-0' : '0-1';
    count[game.result === '1/2-1/2' ? 'drawn' : game.result === won ? 'won' : 'lost']++;
  }
  const { won, drawn, lost } = count;
  if (won + drawn + lost === 0) return '';
  return [
    `${won} ${won === 1 ? t('vitória', 'win') : t('vitórias', 'wins')}`,
    `${drawn} ${drawn === 1 ? t('empate', 'draw') : t('empates', 'draws')}`,
    `${lost} ${lost === 1 ? t('derrota', 'loss') : t('derrotas', 'losses')}`,
  ].join(', ');
}

export function GamesPage() {
  useLang();
  const client = useQueryClient();
  const queue = useAnalysisQueue();
  const [params, setParams] = useSearchParams();
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const reviewed = useQuery({ queryKey: ['reviewed'], queryFn: listReviewedGames });
  const outdated = useQuery({ queryKey: ['reviewed', 'outdated'], queryFn: listOutdatedGames });
  const username = settings.data?.username ?? null;
  // Quem joga no chess.com e volta para esta aba encontra a partida nova.
  const remote = { staleTime: 60_000, refetchOnWindowFocus: true };
  const months = useQuery({
    queryKey: ['months', username],
    queryFn: username ? () => fetchMonths(username) : skipToken,
    ...remote,
  });
  const month = months.data?.find((name) => name === params.get('mes')) ?? months.data?.[0];
  const games = useQuery({
    queryKey: ['games', username, month],
    queryFn: username && month ? () => fetchGames(username, month) : skipToken,
    ...remote,
  });
  // A última partida é do mês mais novo, qualquer que seja o mês na lista.
  const newest = months.data?.[0];
  const recent = useQuery({
    queryKey: ['games', username, newest],
    queryFn: username && newest ? () => fetchGames(username, newest) : skipToken,
    ...remote,
  });

  const title = <title>{`${t('Partidas', 'Games')} | Blunder`}</title>;
  if (settings.isError || reviewed.isError || outdated.isError) {
    return (
      <div className="pt-6">
        {title}
        <Notice
          kind="error"
          title={t('Não deu para abrir os dados salvos', 'Couldn’t open your saved data')}
        >
          {t(
            'O navegador bloqueou o armazenamento. Uma janela anônima pode causar isso.',
            'The browser blocked storage. A private window can cause this.',
          )}
        </Notice>
      </div>
    );
  }
  if (!settings.data || !reviewed.data || !outdated.data) return title;

  const { depth } = settings.data;
  const reviews = new Map(reviewed.data.map(({ review }) => [review.gameId, review]));
  const old = new Set(outdated.data.map(({ id }) => id));
  const analyzed = [...reviewed.data.map(({ game }) => game), ...outdated.data].sort(
    (a, b) => b.endTime - a.endTime,
  );
  if (!username && analyzed.length === 0) {
    return (
      <>
        {title}
        <FirstVisit />
      </>
    );
  }

  const showAnalyzed = analyzed.length > 0 && (!username || params.get('mes') === ANALYZED);
  const shown = showAnalyzed ? analyzed : games.data?.games;
  const idle = queue.jobs.length === 0;
  const pending = showAnalyzed
    ? []
    : (shown ?? []).filter(({ id }) => !reviews.has(id) && !old.has(id) && !(id in queue.errors));
  const next = pending.slice(0, BATCH);
  const toUpdate = outdated.data.filter(({ id }) => !(id in queue.errors));

  const statusOf = (game: Game): GameStatus => {
    const job = queue.jobs.find((queued) => queued.game.id === game.id);
    if (job) return { type: 'analyzing', done: job.done, total: job.total };
    const review = reviews.get(game.id);
    if (!review) return { type: old.has(game.id) ? 'outdated' : 'new' };
    const side = sideOf(game, username);
    return {
      type: 'reviewed',
      accuracy: side && review.accuracy[side],
      rating: side && review.rating[side],
    };
  };

  const open = (game: Game) => {
    client.setQueryData(['game', game.id], game);
    void saveGame(game);
  };
  // Sem internet, vale a última que está salva.
  const waiting = recent.isPending && !months.isError && months.data?.length !== 0;
  const latest =
    recent.data?.games[0] ??
    (waiting ? undefined : analyzed.find((game) => sideOf(game, username) !== null));

  const chosen = showAnalyzed ? ANALYZED : month;
  const options = [
    // Sem os meses, a lista não pode parecer que já mostra as analisadas.
    ...(chosen ? [] : [{ value: '', label: months.isError ? t('Escolha', 'Pick one') : '…' }]),
    ...(analyzed.length > 0
      ? [
          {
            value: ANALYZED,
            label: t(`Já analisadas (${analyzed.length})`, `Analyzed (${analyzed.length})`),
          },
        ]
      : []),
    ...(months.data ?? []).map((value) => ({ value, label: monthName(value) })),
  ];

  const list = () => {
    if (shown && shown.length > 0) {
      return (
        <GameList
          key={`${username} ${chosen}`}
          games={shown}
          username={username}
          statusOf={statusOf}
          onOpen={open}
        />
      );
    }
    const failed = months.isLoadingError ? months : games.isLoadingError ? games : null;
    if (failed) {
      return (
        <Notice
          kind="error"
          title={t('As partidas não chegaram', 'Couldn’t get your games')}
          action={
            <Button variant="primary" onClick={() => void failed.refetch()}>
              {t('Tentar de novo', 'Try again')}
            </Button>
          }
        >
          {t(errorText(failed.error))}
        </Notice>
      );
    }
    if (months.data?.length === 0) {
      return (
        <Notice
          kind="empty"
          title={t('Nenhuma partida ainda', 'No games yet')}
          action={
            <Button variant="primary" onClick={() => void months.refetch()}>
              {t('Buscar de novo', 'Check again')}
            </Button>
          }
        >
          {t(
            `${username} não terminou nenhuma partida no chess.com. Jogue uma e volte aqui.`,
            `${username} hasn’t finished a game on chess.com. Play one and come back.`,
          )}
        </Notice>
      );
    }
    if (shown && month) {
      return (
        <Notice
          kind="empty"
          title={t('Nada para analisar neste mês', 'Nothing to analyze this month')}
        >
          {t('Escolha outro mês.', 'Pick another month.')}
        </Notice>
      );
    }
    return <Notice kind="loading" title={t('Buscando partidas', 'Getting your games')} />;
  };

  return (
    <div className="grid items-start gap-x-10 gap-y-5 pt-2 lg:grid-cols-[19rem_minmax(0,1fr)]">
      {title}
      {username && (latest || waiting) && (
        <div className="lg:col-span-2 lg:pb-3">
          <NextStep username={username} latest={latest} reviewed={reviewed.data} onOpen={open} />
        </div>
      )}
      <div className="grid gap-5 lg:sticky lg:top-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h1 className="text-2xl wrap-anywhere">{username ?? t('Suas partidas', 'Your games')}</h1>
          {username && <ChangeUser username={username} />}
        </div>
        {!username && <UserForm username={null} />}
        {username && (analyzed.length > 0 || month || months.isPending) && (
          <div className="grid gap-2">
            <Select
              label={t('Mostrar', 'Show')}
              value={chosen ?? ''}
              options={options}
              onChange={(event) => setParams({ mes: event.target.value }, { replace: true })}
            />
            <p className="min-h-5 text-sm text-muted">{record(shown ?? [], username)}</p>
          </div>
        )}
        <QueuePanel depth={depth} />
        <div className="flex flex-wrap items-center gap-x-2">
          {(!idle || next.length > 0) && (
            // Um botão só: quem usa o teclado não perde o foco quando ele vira "Parar".
            <Button onClick={() => (idle ? enqueue(next, depth) : cancelAnalysis())}>
              {!idle
                ? t('Parar', 'Stop')
                : next.length === 1
                  ? t('Analisar a que falta', 'Analyze the last one')
                  : t(`Analisar ${next.length} partidas`, `Analyze ${next.length} games`)}
            </Button>
          )}
          <PastePgn />
        </div>
        {idle && toUpdate.length > 0 && (
          <div className="flex flex-wrap items-center text-sm text-muted">
            {toUpdate.length === 1
              ? t('1 análise de uma versão anterior.', '1 analysis from an older version.')
              : t(
                  `${toUpdate.length} análises de uma versão anterior.`,
                  `${toUpdate.length} analyses from an older version.`,
                )}
            <Button variant="ghost" className="-my-2" onClick={() => enqueue(toUpdate, depth)}>
              {t('Atualizar', 'Update')}
            </Button>
          </div>
        )}
      </div>
      <div className="sheet @container min-w-0 p-3 sm:p-4">
        {list()}
        {!showAnalyzed && games.data && games.data.skipped > 0 && (
          <p className="pt-4 text-sm text-muted">
            {t(
              `Fora da lista: ${games.data.skipped} de variantes (como Chess960) ou sem lances.`,
              `Not listed: ${games.data.skipped} from variants (like Chess960) or without moves.`,
            )}
          </p>
        )}
      </div>
    </div>
  );
}

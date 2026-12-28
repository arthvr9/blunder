import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { saveGame, saveReview } from '@/data';
import { analyzeGame, openingOf } from '@/engine';
import { errorText, type Localized } from '@/i18n';
import type { Game, GameReview } from '@/types';

/** `total` é 0 enquanto a partida espera a vez. */
export type AnalysisJob = { game: Game; depth: number; done: number; total: number };
export type QueueState = {
  /** jobs[0] é a que está rodando. */
  jobs: AnalysisJob[];
  /** Partidas prontas desde que a fila saiu do zero. */
  finished: number;
  /** Falhas por id de partida, até tentar de novo. */
  errors: Record<string, { game: Game; message: Localized }>;
};

let state: QueueState = { jobs: [], finished: 0, errors: {} };
let running: AbortController | null = null;
let onSaved: ((game: Game, review: GameReview) => Promise<void>) | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<QueueState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export const getQueue = (): QueueState => state;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function stop() {
  running?.abort();
  running = null;
}

/** Só uma partida por vez: a engine já divide as posições entre todos os workers. */
async function pump() {
  const job = state.jobs[0];
  if (running || !job) return;
  const { game, depth } = job;
  const controller = new AbortController();
  running = controller;
  const others = () => state.jobs.filter((other) => other.game.id !== game.id);
  try {
    const review = await analyzeGame(game, {
      depth,
      signal: controller.signal,
      onProgress: (done, total) =>
        setState({
          jobs: state.jobs.map((other) =>
            other.game.id === game.id ? { ...other, done, total } : other,
          ),
        }),
    });
    // PGN de fora do chess.com costuma vir sem o nome da abertura.
    const opening = game.opening ? null : await openingOf(review.moves);
    const saved = opening ? { ...game, opening: opening.name, eco: opening.eco } : game;
    controller.signal.throwIfAborted();
    await saveGame(saved);
    await saveReview(review);
    await onSaved?.(saved, review);
    setState({ jobs: others(), finished: state.finished + 1 });
  } catch (error) {
    // Quem abortou já arrumou a fila e chamou a próxima.
    if (controller.signal.aborted) return;
    const failure = { game, message: errorText(error) };
    setState({ jobs: others(), errors: { ...state.errors, [game.id]: failure } });
  }
  if (running !== controller) return;
  running = null;
  void pump();
}

function add(games: Game[], depth: number) {
  const { jobs } = state;
  const fresh = games
    .filter(({ id }) => !jobs.some(({ game }) => game.id === id))
    .map((game): AnalysisJob => ({ game, depth, done: 0, total: 0 }));
  const errors = { ...state.errors };
  for (const { id } of games) delete errors[id];
  setState({
    jobs: [...jobs, ...fresh],
    finished: jobs.length === 0 ? 0 : state.finished,
    errors,
  });
}

/** Põe as partidas no fim da fila. As que já estão nela não entram de novo. */
export function enqueue(games: Game[], depth: number) {
  add(games, depth);
  void pump();
}

/** Analisa esta agora. A que estava rodando recomeça depois. */
export function analyzeNow(game: Game, depth: number) {
  if (state.jobs[0]?.game.id === game.id) return;
  stop();
  add([game], depth);
  const isThis = (job: AnalysisJob) => job.game.id === game.id;
  const rest = state.jobs.filter((job) => !isThis(job));
  setState({
    jobs: [...state.jobs.filter(isThis), ...rest.map((job) => ({ ...job, done: 0, total: 0 }))],
  });
  void pump();
}

/** Tira uma partida da fila, ou esvazia a fila inteira quando não recebe id. */
export function cancelAnalysis(id?: string) {
  if (id === undefined || state.jobs[0]?.game.id === id) stop();
  setState({ jobs: id === undefined ? [] : state.jobs.filter(({ game }) => game.id !== id) });
  void pump();
}

/** Estado da fila; também mantém as telas em dia quando uma análise termina. */
export function useAnalysisQueue(): QueueState {
  const client = useQueryClient();
  useEffect(() => {
    onSaved = async (game, review) => {
      client.setQueryData(['game', game.id], game);
      client.setQueryData(['review', game.id], review);
      void client.invalidateQueries({ queryKey: ['exercises'] }); // Treino
      // Inclui ['reviewed', 'outdated'].
      // Espera a lista: senão a linha pisca como "nova" entre o fim da análise e a releitura.
      await client.invalidateQueries({ queryKey: ['reviewed'] });
    };
  }, [client]);
  return useSyncExternalStore(subscribe, getQueue);
}

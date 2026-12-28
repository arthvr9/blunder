// API pública de dados. As telas importam SÓ daqui.
import { createStore, entries, get, set, update, values } from 'idb-keyval';

import type { Exercise, ExerciseProgress, Game, GameReview, Settings } from '@/types';

import { deriveExercises } from './exercises';

export { gameFromPgn } from './pgn';

/** Erro de API com mensagem pt-BR pronta para a tela. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(username: string, path: string): Promise<T> {
  const user = username.trim();
  if (!/^[\w-]+$/.test(user)) {
    throw new ApiError('Nome de usuário inválido. Use só letras, números, "_" e "-".', 400);
  }
  const offline = 'O servidor local não respondeu. Confira se o "npm run dev" está rodando.';
  const response = await fetch(`/api/players/${user}/${path}`).catch(() => {
    throw new ApiError(offline, 0);
  });
  // Com o backend fora do ar, o proxy do Vite responde um erro sem JSON.
  const body: T & { error?: string } = await response.json().catch(() => {
    throw new ApiError(offline, response.status);
  });
  if (!response.ok) throw new ApiError(body.error ?? offline, response.status);
  return body;
}

/** Meses com partidas, do mais recente ao mais antigo: "2026-12". */
export async function fetchMonths(username: string): Promise<string[]> {
  return (await request<{ months: string[] }>(username, 'months')).months;
}

/** Partidas do mês, mais recentes primeiro. `skipped` = variantes (960, bughouse…) ignoradas. */
export function fetchGames(
  username: string,
  month: string,
): Promise<{ games: Game[]; skipped: number }> {
  return request(username, `games/${encodeURIComponent(month)}`);
}

// Persistência local (IndexedDB). createStore não cria dois stores no mesmo banco: um banco por store.
const games = createStore('chess-reviewer-games', 'games');
const reviews = createStore('chess-reviewer-reviews', 'reviews');
const progress = createStore('chess-reviewer-progress', 'progress');
const settings = createStore('chess-reviewer-settings', 'settings');

export function saveGame(game: Game): Promise<void> {
  return set(game.id, game, games);
}

export async function getGame(id: string): Promise<Game | null> {
  return (await get<Game>(id, games)) ?? null;
}

export function saveReview(review: GameReview): Promise<void> {
  return set(review.gameId, review, reviews);
}

export async function getReview(gameId: string): Promise<GameReview | null> {
  return (await get<GameReview>(gameId, reviews)) ?? null;
}

/** Partidas analisadas, da mais recente à mais antiga pela data em que foram jogadas. */
export async function listReviewedGames(): Promise<{ game: Game; review: GameReview }[]> {
  // ponytail: lê tudo do banco; paginar se houver milhares de partidas analisadas.
  const [allGames, allReviews] = await Promise.all([
    entries<string, Game>(games),
    values<GameReview>(reviews),
  ]);
  const byId = new Map(allGames);
  return allReviews
    .flatMap((review) => {
      const game = byId.get(review.gameId);
      return game ? [{ game, review }] : [];
    })
    .sort((a, b) => b.game.endTime - a.game.endTime);
}

/** Erros ('mistake' | 'blunder') do usuário nas partidas analisadas, pendentes primeiro. */
export async function listExercises(
  username: string,
): Promise<{ exercise: Exercise; progress: ExerciseProgress }[]> {
  const [reviewed, done] = await Promise.all([
    listReviewedGames(),
    entries<string, ExerciseProgress>(progress),
  ]);
  return deriveExercises(username, reviewed, new Map(done));
}

/** Conta a tentativa. Uma vez resolvido, um erro posterior não apaga `solvedAt`. */
export function recordAttempt(exerciseId: string, solved: boolean): Promise<void> {
  return update<ExerciseProgress>(
    exerciseId,
    (old) => ({
      attempts: (old?.attempts ?? 0) + 1,
      solvedAt: old?.solvedAt ?? (solved ? Date.now() : null),
    }),
    progress,
  );
}

const DEFAULT_SETTINGS: Settings = { username: null, depth: 14 };

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await get<Settings>('settings', settings)) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  await update<Settings>(
    'settings',
    (old) => ({ ...DEFAULT_SETTINGS, ...old, ...patch }),
    settings,
  );
  return getSettings();
}

// API pública de dados. As telas importam SÓ daqui.
import { createStore, entries, get, set, update, values } from 'idb-keyval';

import { AppError, both, type Localized } from '@/i18n';
import {
  REVIEW_VERSION,
  type Exercise,
  type ExerciseProgress,
  type Game,
  type GameReview,
  type Settings,
} from '@/types';

import { deriveExercises } from './exercises';

export { gameFromPgn } from './pgn';

/** Erro de API, com o texto pronto para a tela em `text`. */
export class ApiError extends AppError {
  constructor(
    text: Localized,
    readonly status: number,
  ) {
    super(text);
  }
}

async function request<T>(username: string, path: string): Promise<T> {
  const user = username.trim();
  if (!/^[\w-]+$/.test(user)) {
    throw new ApiError(both('Nome de usuário inválido. Use só letras, números, "_" e "-".', 'Invalid username. Use only letters, numbers, "_" and "-".'), 400);
  }
  const offline = navigator.onLine === false
    ? both('Você está sem internet. O que já foi analisado continua disponível aqui.', 'You are offline. Everything you already analyzed is still here.')
    : both('O servidor não respondeu. Tente de novo em instantes.', 'The server did not respond. Try again in a moment.');
  const response = await fetch(`/api/players/${user}/${path}`).catch(() => {
    throw new ApiError(offline, 0);
  });
  // Com o backend fora do ar, o proxy do Vite responde um erro sem JSON.
  const body: T & { error?: Localized } = await response.json().catch(() => {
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

/** Partidas salvas antes dos dois idiomas guardavam `termination` como texto. */
type StoredGame = Omit<Game, 'termination'> & { termination: Localized | string | null };
const readGame = ({ termination, ...game }: StoredGame): Game => ({
  ...game,
  termination: typeof termination === 'string' ? both(termination, termination) : termination,
});

export async function getGame(id: string): Promise<Game | null> {
  const game = await get<StoredGame>(id, games);
  return game ? readGame(game) : null;
}

export function saveReview(review: GameReview): Promise<void> {
  return set(review.gameId, review, reviews);
}

/** null também para análise de versão antiga: a tela refaz. */
export async function getReview(gameId: string): Promise<GameReview | null> {
  const review = await get<GameReview>(gameId, reviews);
  return review?.version === REVIEW_VERSION ? review : null;
}

async function readReviewed(): Promise<{ game: Game; review: GameReview }[]> {
  // ponytail: lê tudo do banco; paginar se houver milhares de partidas analisadas.
  const [allGames, allReviews] = await Promise.all([
    entries<string, StoredGame>(games),
    values<GameReview>(reviews),
  ]);
  const byId = new Map(allGames);
  return allReviews
    .flatMap((review) => {
      const game = byId.get(review.gameId);
      return game ? [{ game: readGame(game), review }] : [];
    })
    .sort((a, b) => b.game.endTime - a.game.endTime);
}

/** Partidas analisadas, da mais recente à mais antiga pela data em que foram jogadas. */
export async function listReviewedGames(): Promise<{ game: Game; review: GameReview }[]> {
  return (await readReviewed()).filter(({ review }) => review.version === REVIEW_VERSION);
}

/** Partidas com análise de versão antiga, para oferecer a atualização em lote. */
export async function listOutdatedGames(): Promise<Game[]> {
  return (await readReviewed())
    .filter(({ review }) => review.version !== REVIEW_VERSION)
    .map(({ game }) => game);
}

/** Erros (`isError`) do usuário nas partidas analisadas, pendentes primeiro. */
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

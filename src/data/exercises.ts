import type { Exercise, ExerciseProgress, Game, GameReview } from '@/types';

/** Erros do usuário nas partidas analisadas: pendentes primeiro, depois partida mais recente. */
export function deriveExercises(
  username: string,
  reviewed: { game: Game; review: GameReview }[],
  progress: ReadonlyMap<string, ExerciseProgress>,
): { exercise: Exercise; progress: ExerciseProgress }[] {
  const user = username.trim().toLowerCase();
  return reviewed
    .flatMap(({ game, review }) =>
      review.moves
        .filter(
          ({ color, quality }) =>
            (quality === 'mistake' || quality === 'blunder') &&
            (color === 'w' ? game.white : game.black).username.toLowerCase() === user,
        )
        .map((move) => {
          const id = `${game.id}:${move.ply}`;
          const opponent = (move.color === 'w' ? game.black : game.white).username;
          return {
            exercise: { id, gameId: game.id, opponent, endTime: game.endTime, move },
            progress: progress.get(id) ?? { attempts: 0, solvedAt: null },
          };
        }),
    )
    .sort(
      (a, b) =>
        Number(a.progress.solvedAt !== null) - Number(b.progress.solvedAt !== null) ||
        b.exercise.endTime - a.exercise.endTime ||
        a.exercise.gameId.localeCompare(b.exercise.gameId) ||
        a.exercise.move.ply - b.exercise.move.ply,
    );
}

import type { Exercise, ExerciseProgress, MoveReview } from '@/types';

export type TrainingItem = { exercise: Exercise; progress: ExerciseProgress };

const SESSION_SIZE = 10;

/**
 * Exercícios da rodada: os menos tentados primeiro e, entre eles, um de cada partida por vez,
 * para não treinar a mesma partida em sequência.
 */
export function buildSession(items: TrainingItem[]): Exercise[] {
  const seen = new Map<string, number>();
  return items
    .map(({ exercise, progress }) => {
      const turn = seen.get(exercise.gameId) ?? 0;
      seen.set(exercise.gameId, turn + 1);
      return { exercise, turn, attempts: progress.attempts };
    })
    .sort((a, b) => a.attempts - b.attempts || a.turn - b.turn)
    .slice(0, SESSION_SIZE)
    .map(({ exercise }) => exercise);
}

/** Tira do comentário as frases que entregam o melhor lance. "em d4" é casa, não lance. */
export function withoutSpoilers(comment: string, answers: string[]): string {
  return comment
    .split(/(?<=\.)\s+/)
    .filter(
      (sentence) =>
        !answers.some((san) =>
          new RegExp(`(?<!\\bem )(?<!\\w)${san.replace(/[+#]$/, '')}(?!\\w)`).test(
            sentence,
          ),
        ),
    )
    .join(' ');
}

/** Vale qualquer lance bom, não só o primeiro da engine. */
export const isSolution = (review: MoveReview): boolean =>
  review.quality === 'best' || review.quality === 'good';

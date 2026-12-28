import { both, type Localized } from '@/i18n';
import { isError, type Exercise, type ExerciseProgress, type MoveReview } from '@/types';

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

/**
 * Como a posição estava antes do erro. O comentário da análise cita o melhor lance, então ele só
 * aparece depois da resposta; até lá, o enunciado sai dos números. Também não conta que havia mate.
 */
export function situation({ winBefore, quality }: Pick<MoveReview, 'winBefore' | 'quality'>): Localized {
  if (quality === 'miss') {
    return both('Seu adversário tinha acabado de errar.', 'Your opponent had just slipped up.');
  }
  if (winBefore >= 85) return both('Você estava ganhando.', 'You were winning.');
  if (winBefore >= 60) return both('Você estava melhor.', 'You were better.');
  if (winBefore > 40) return both('O jogo estava igual.', 'The game was even.');
  return both('Você já estava pior, mas dava para segurar mais.', 'You were already worse, but you could have held on longer.');
}

/** Vale qualquer lance bom, não só o primeiro da engine. */
export const isSolution = ({ quality }: Pick<MoveReview, 'quality'>): boolean =>
  !isError(quality) && quality !== 'inaccuracy';

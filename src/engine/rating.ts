import type { Color, MoveReview, RatingEstimate, Score, TimeClass } from '@/types';

// Calibrado em 28/12/2026 com 310 partidas ranqueadas do chess.com (620 lados, ratings de 100 a 3030,
// bullet, blitz e rapid), analisadas na profundidade 14. Em outras 78 partidas, de jogadores que não
// entraram no ajuste: erro médio absoluto de 440 pontos, correlação 0,78 e 65% dos ratings reais
// dentro da faixa (72% na validação cruzada do ajuste).

/**
 * A força é medida numa escala em que 0 é o centro da amostra. A conversão é curva porque, nos dados,
 * a qualidade dos lances sobe depressa até uns 1000 pontos e devagar daí em diante.
 */
const toRating = (strength: number) => 2648 * Math.exp(0.2911 * strength) - 1500;

/**
 * Por fase: a perda (em log) esperada de um jogador médio, o peso de cada lance e a informação que
 * ele traz. Um erro na abertura diz mais sobre a força do que um erro no fim da partida.
 */
const OPENING = { expected: 0.326, weight: 0.623, info: 0.0743 }; // lances 1 a 5
const MIDDLE = { expected: 0.614, weight: 0.501, info: 0.1149 }; // 6 a 15
const LATE = { expected: 0.674, weight: 0.272, info: 0.0416 }; // 16 em diante

/** Correção por ritmo: no mesmo rating, quem tem menos tempo erra mais. `daily` não foi medido. */
const PACE: Record<TimeClass, number> = { bullet: 0.197, blitz: -0.052, rapid: -0.172, daily: 0 };

/** Com 5 lances o erro médio é de 590 pontos, perto dos 680 de um chute fixo; com 8 cai para 540. */
const MIN_MOVES = 8;

const clamp = (value: number) => Math.min(3000, Math.max(100, value));
const round = (value: number) => Math.round(clamp(value) / 50) * 50;

function centipawns(score: Score, side: Color): number {
  const mate = score.type === 'mate';
  const white = mate ? (score.winner === 'w' ? 1000 : -1000) : Math.min(1000, Math.max(-1000, score.value));
  return side === 'w' ? white : -white;
}

/** Quanto o lance custou, em log: a diferença entre perder 0 e 50 centipeões pesa mais que entre 500 e 550. */
function cost(move: MoveReview): number {
  if (move.alternatives[0]?.uci === move.uci) return 0;
  const loss = centipawns(move.scoreBefore, move.color) - centipawns(move.scoreAfter, move.color);
  return Math.log(1 + Math.max(0, loss) / 50);
}

/** Estima a força com que `side` jogou a partida. null quando há lances de menos. */
export function estimateRating(
  moves: MoveReview[],
  side: Color,
  timeClass: TimeClass | null,
): RatingEstimate | null {
  // Com a partida já decidida, quase todo lance serve: não informa a força.
  const live = moves.filter((move) => move.color === side && move.winBefore > 2 && move.winBefore < 98);
  if (live.length < MIN_MOVES) return null;
  let evidence = 0;
  let certainty = 1; // começa no jogador médio e se afasta dele conforme os lances se acumulam
  for (const move of live) {
    const phase = move.ply <= 10 ? OPENING : move.ply <= 30 ? MIDDLE : LATE;
    evidence += phase.weight * (phase.expected - cost(move));
    certainty += phase.info;
  }
  const strength = evidence / certainty + (timeClass ? PACE[timeClass] : 0);
  const margin = 1.4 / Math.sqrt(certainty);
  return {
    value: round(toRating(strength)),
    low: round(toRating(strength - margin)),
    high: round(toRating(strength + margin)),
  };
}

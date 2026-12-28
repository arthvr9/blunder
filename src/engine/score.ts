import type { AdvantageSpan, Color, MoveQuality, Score } from '@/types';

export const otherSide = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Chance de vitória (0–100) para `side`, pela curva logística do Lichess. */
export function winPercent(score: Score, side: Color): number {
  if (score.type === 'mate') return score.winner === side ? 100 : 0;
  const cp = side === 'w' ? score.value : -score.value;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Precisão de um lance, com a fórmula pública do Lichess (inclui o +1 de tolerância). */
export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  return clamp(103.1668100711649 * Math.exp(-0.04354415386953951 * loss) - 3.166924740191411 + 1, 0, 100);
}

/** Lance da engine, lance único ou perda desprezível é sempre `best`. */
export function classify(loss: number, isEngineMove: boolean, isOnlyMove: boolean): MoveQuality {
  if (isEngineMove || isOnlyMove || loss <= 1) return 'best';
  if (loss >= 30) return 'blunder';
  if (loss >= 20) return 'mistake';
  if (loss >= 10) return 'inaccuracy';
  return 'good';
}

/**
 * Precisão da partida como no Lichess: média entre a média ponderada pela volatilidade do momento
 * e a média harmônica. `wins` são as chances das brancas em cada posição (N lances = N+1 valores).
 */
export function gameAccuracy(wins: number[], moves: { color: Color; accuracy: number }[], side: Color): number {
  const size = clamp(Math.floor(moves.length / 10), 2, 8);
  let weighted = 0;
  let weights = 0;
  let inverse = 0;
  let count = 0;
  moves.forEach(({ color, accuracy }, i) => {
    if (color !== side) return;
    const end = Math.max(size, i + 2);
    const window = wins.slice(Math.max(0, end - size), end);
    const mean = window.reduce((sum, win) => sum + win, 0) / window.length;
    const deviation = Math.sqrt(window.reduce((sum, win) => sum + (win - mean) ** 2, 0) / window.length);
    const weight = clamp(deviation, 0.5, 12);
    weighted += accuracy * weight;
    weights += weight;
    inverse += 1 / Math.max(1, accuracy);
    count++;
  });
  return count === 0 ? 100 : (weighted / weights + count / inverse) / 2;
}

/**
 * Trechos de vantagem: entra com 62% de chance de vitória e só sai abaixo de 56%.
 * Trechos com menos de 3 lances no meio da partida são erros devolvidos na hora: o anterior os absorve.
 */
export function advantageSpans(winsAfterMove: number[]): AdvantageSpan[] {
  const raw: AdvantageSpan[] = [];
  let side: Color | 'equal' = 'equal';
  winsAfterMove.forEach((white, i) => {
    const holds = (side === 'w' && white >= 56) || (side === 'b' && white <= 44);
    if (white >= 62) side = 'w';
    else if (white <= 38) side = 'b';
    else if (!holds) side = 'equal';
    const last = raw.at(-1);
    if (last?.side === side) last.to = i + 1;
    else raw.push({ from: i + 1, to: i + 1, side });
  });

  const spans: AdvantageSpan[] = [];
  raw.forEach((span, i) => {
    const last = spans.at(-1);
    const brief = span.to - span.from < 2 && i < raw.length - 1;
    if (last && (last.side === span.side || brief)) last.to = span.to;
    else spans.push({ ...span });
  });
  return spans;
}

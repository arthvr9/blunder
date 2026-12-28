import { type AdvantageSpan, type Color, isError, type MoveQuality, type Score } from '@/types';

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

/** Classe só pela perda. Lance da engine ou perda desprezível é sempre `best`. */
export function classify(loss: number, isEngineMove: boolean): MoveQuality {
  if (isEngineMove || loss <= 1) return 'best';
  if (loss >= 30) return 'blunder';
  if (loss >= 20) return 'mistake';
  if (loss >= 10) return 'inaccuracy';
  return 'good';
}

/**
 * O lance passou a permitir mate forçado, o que a perda não mostra quando a posição já era ruim.
 * Devolve a classe mínima, com os cortes do Lichess; null se não permite ou se já havia mate.
 */
export function allowedMate(before: Score, after: Score, side: Color): MoveQuality | null {
  if (after.type !== 'mate' || after.winner === side) return null;
  if (before.type === 'mate') return before.winner === side ? 'blunder' : null;
  const cp = side === 'w' ? before.value : -before.value;
  if (cp > -700) return 'blunder';
  // Mate curto se vê no tabuleiro: é erro mesmo com a partida perdida.
  return cp > -1000 || after.moves <= 3 ? 'mistake' : 'inaccuracy';
}

const SEVERITY: MoveQuality[] = ['inaccuracy', 'mistake', 'blunder'];

/** Classe final do lance. A ordem das regras é a prioridade entre elas. */
export function decideQuality(facts: {
  loss: number;
  isEngineMove: boolean;
  onlyMove: boolean;
  threwStalemate: boolean; // afogou o adversário com a posição ganha
  special: 'brilliant' | 'great' | 'tricky' | null;
  allowedMate: MoveQuality | null;
  wastedChance: boolean;
  inBook: boolean;
}): MoveQuality {
  if (facts.onlyMove) return 'best';
  if (facts.threwStalemate) return 'blunder';
  if (facts.special) return facts.special;
  const byLoss = classify(facts.loss, facts.isEngineMove);
  const floor = facts.allowedMate;
  const quality = floor && SEVERITY.indexOf(floor) > SEVERITY.indexOf(byLoss) ? floor : byLoss;
  if (isError(quality)) return facts.wastedChance ? 'miss' : quality;
  if (quality === 'inaccuracy') return quality; // teoria ruim continua imprecisa
  return facts.inBook ? 'book' : quality;
}

/** Classes que não descontam nada da precisão. */
export const isFlawless = (quality: MoveQuality) =>
  quality === 'brilliant' || quality === 'great' || quality === 'tricky' || quality === 'best' || quality === 'book';

/**
 * O adversário errou e deu vantagem clara, e o lance devolveu a vantagem sem ficar pior do que
 * estava antes daquele erro. `before`, `after` e `earlier` são chances de quem jogou o lance.
 */
export function wastedChance(previous: MoveQuality, earlier: number, before: number, after: number): boolean {
  return isError(previous) && before >= 65 && after >= earlier - 2; // 2 = oscilação entre buscas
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

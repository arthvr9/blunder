import { Chess, type Move } from 'chess.js';

import type { BoardMove } from '@/components/Board';
import type { Alternative, EngineLine, MoveReview } from '@/types';

export type PlayedMove = Pick<
  MoveReview,
  'ply' | 'color' | 'san' | 'uci' | 'fenBefore' | 'fenAfter'
>;

/** Lances que a pessoa testou no tabuleiro. Saem da partida depois do lance `base`. */
export type Variation = {
  base: number;
  moves: PlayedMove[];
  /** Quantos lances da variante estão no tabuleiro. Sempre 1 ou mais: com 0, é a partida. */
  at: number;
};

export const toPlayed = (move: Move, ply: number): PlayedMove => ({
  ply,
  color: move.color,
  san: move.san,
  uci: move.lan,
  fenBefore: move.before,
  fenAfter: move.after,
});

/**
 * Um lance jogado no tabuleiro: segue a linha que já existe (partida ou variante) quando é o próximo
 * dela, ou abre outra a partir dali. `from` é o lance da partida que está no tabuleiro.
 */
export function playMove(
  game: PlayedMove[],
  { from, fen, variation }: { from: number; fen: string; variation: Variation | null },
  move: BoardMove,
): { ply: number; variation: Variation | null } {
  const base = variation?.base ?? from;
  const kept = variation?.moves.slice(0, variation.at) ?? [];
  const next = variation ? variation.moves[variation.at] : game[from];
  const played = toPlayed(new Chess(fen).move(move), base + kept.length + 1);
  if (next?.uci === played.uci) {
    return variation
      ? { ply: base, variation: { ...variation, at: variation.at + 1 } }
      : { ply: from + 1, variation: null };
  }
  return { ply: base, variation: { base, moves: [...kept, played], at: kept.length + 1 } };
}

/** As linhas da engine no formato da lista de alternativas. */
export const toAlternatives = (fen: string, lines: EngineLine[]): Alternative[] =>
  lines.flatMap(({ score, pv }) => {
    const chess = new Chess(fen);
    const [first, ...rest] = pv.slice(0, 5).map((uci) => chess.move(uci));
    if (!first) return [];
    return [{ san: first.san, uci: first.lan, score, pvSan: [first, ...rest].map((m) => m.san) }];
  });

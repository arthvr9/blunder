// Só para os testes: avaliações escritas à mão, no formato que a engine devolve.
import { Chess } from 'chess.js';

import type { Color, EngineLine, MoveReview, PositionEval, Score } from '@/types';

import { reviewMove, terminalEval } from './analysis';
import { playLine } from './board';

export const cp = (value: number): Score => ({ type: 'cp', value });
export const mate = (moves: number, winner: Color): Score => ({ type: 'mate', moves, winner });
export const line = (score: Score, pv: string): EngineLine => ({ score, pv: pv.split(' ') });
export const evalOf = (fen: string, ...lines: EngineLine[]): PositionEval => ({
  fen,
  depth: 14,
  score: lines[0]?.score ?? cp(0),
  lines,
});

type Extra = Pick<Parameters<typeof reviewMove>[0], 'previous' | 'book' | 'probes'>;

/** Julga um lance com as avaliações dadas; sem linhas depois, usa o fim de jogo real. */
export function judge(fen: string, uci: string, before: EngineLine[], after: EngineLine[], extra: Extra = {}): MoveReview {
  const move = playLine(fen, [uci])[0];
  if (!move) throw new Error('lance de teste ilegal');
  return reviewMove({
    ...extra,
    move,
    before: evalOf(fen, ...before),
    after: terminalEval(new Chess(move.after), 14) ?? evalOf(move.after, ...after),
  }).review;
}

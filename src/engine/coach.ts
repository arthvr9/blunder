import type { Chess } from 'chess.js';

import { AppError, both } from '@/i18n';
import type { Color, EngineLine, Score } from '@/types';

export const MIN_ENGINE_ELO = 1320; // piso do UCI_Elo no Stockfish
const MIN_ELO = 100;

const centipawns = (score: Score, side: Color) => {
  const cp = score.type === 'cp' ? score.value : score.winner === 'w' ? 2000 : -2000;
  return Math.max(-2000, Math.min(2000, side === 'w' ? cp : -cp));
};

/**
 * Lance para forças abaixo do piso do Stockfish: sorteio entre todos os lances, com peso que cai
 * conforme o prejuízo. Quanto menor o Elo, mais alta a "temperatura" e mais caro o erro que passa.
 * ponytail: calibrado por partidas entre níveis, não por Elo real; ajuste as duas constantes de temperatura.
 */
export function pickHumanMove(chess: Chess, lines: EngineLine[], elo: number, random = Math.random): string {
  const side = chess.turn();
  const skill = Math.max(0, Math.min(1, (elo - MIN_ELO) / (MIN_ENGINE_ELO - MIN_ELO)));
  const best = lines[0];
  const bestMove = best?.pv[0];
  if (!best || !bestMove) throw new AppError(both('O Stockfish não sugeriu nenhum lance nesta posição.', 'Stockfish did not suggest any move in this position.'));
  if (best.score.type === 'mate' && best.score.winner === side && best.score.moves === 1) {
    if (random() < 0.25 + 0.7 * skill) return bestMove;
  }

  const temperature = 800 * (110 / 800) ** skill;
  const top = centipawns(best.score, side);
  const opening = chess.moveNumber() <= 15;
  const weighted = lines.flatMap(({ score, pv }) => {
    const uci = pv[0];
    if (!uci) return [];
    // Passeio de rei na abertura é fraco até para iniciantes; o roque não conta como passeio.
    const kingWalk =
      opening &&
      chess.findPiece({ type: 'k', color: side }).some((square) => uci.startsWith(square)) &&
      Math.abs(uci.charCodeAt(0) - uci.charCodeAt(2)) < 2;
    return [{ uci, weight: Math.exp((centipawns(score, side) - top) / temperature) * (kingWalk ? 0.2 : 1) }];
  });
  let ticket = random() * weighted.reduce((sum, { weight }) => sum + weight, 0);
  for (const { uci, weight } of weighted) {
    ticket -= weight;
    if (ticket <= 0) return uci;
  }
  return bestMove;
}

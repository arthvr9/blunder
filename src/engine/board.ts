// Fatos conferidos no tabuleiro, sem texto: linhas, saldo de material, trocas e ameaças.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';

import type { Color } from '@/types';

import { otherSide } from './score';

export type Step = { move: Move; balance: number }; // saldo de material acumulado, para o lado pedido
export type Balance = { first: number; last: number };

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const HOME: Record<Color, { n: Square[]; b: Square[] }> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
};

export const isCastling = (move: Move) => move.isKingsideCastle() || move.isQueensideCastle();
export const isCheck = (move: Move) => /[+#]/.test(move.san);

// As mesmas linhas da engine são percorridas por várias regras; repetir os lances era 80% do custo.
// ponytail: esvazia tudo ao encher; trocar por LRU só se isso aparecer num perfil.
const played = new Map<string, Move | null>();
const MAX_PLAYED = 2000; // algumas dezenas de lances de partida

function playMove(fen: string, uci: string): Move | null {
  const key = `${fen} ${uci}`;
  const known = played.get(key);
  if (known !== undefined) return known;
  const chess = new Chess(fen);
  let move: Move | null = null;
  try {
    move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    // Lance que não se aplica: quem chama para a linha aqui.
  }
  if (played.size >= MAX_PLAYED) played.clear();
  played.set(key, move);
  return move;
}

/** Joga uma linha UCI a partir de `fen`, parando no primeiro lance que não se aplica. */
export function playLine(fen: string, ucis: string[]): Move[] {
  const moves: Move[] = [];
  for (const uci of ucis) {
    const move = playMove(moves.at(-1)?.after ?? fen, uci);
    if (!move) break;
    moves.push(move);
  }
  return moves;
}

/** Material que o próprio lance ganha: a peça capturada e a promoção. */
export const materialOf = (move: Move) =>
  (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);

export function walk(fen: string, ucis: string[], side: Color): Step[] {
  let balance = 0;
  return playLine(fen, ucis.slice(0, 12)).map((move) => {
    balance += move.color === side ? materialOf(move) : -materialOf(move);
    return { move, balance };
  });
}

const noisy = (step: Step | undefined) => Boolean(step?.move.captured ?? step?.move.promotion);

/** Saldo só onde a linha está quieta; no meio de uma troca ele mente. Null = nunca se aquieta. */
export function settledBalance(steps: Step[]): Balance | null {
  const quiet = steps.filter((step, i) => !noisy(step) && !noisy(steps[i + 1]));
  const first = quiet[0];
  const last = quiet.at(-1);
  return first && last ? { first: first.balance, last: last.balance } : null;
}

/** A linha até o saldo chegar a `target` sem recaptura em seguida; null se não couber numa frase. */
export function lineUntil(steps: Step[], target: number): Step[] | null {
  const end = steps.findIndex(
    ({ balance }, i) => (target < 0 ? balance <= target : balance >= target) && !noisy(steps[i + 1]),
  );
  return end < 0 || end > 7 ? null : steps.slice(0, end + 1);
}

export const sanLine = (steps: Step[]) => steps.map(({ move }) => move.san).join(' ');

/** Saldo depois que acabam as capturas seguidas na casa onde o lance `start` capturou. */
export function balanceAfterExchange(steps: Step[], start: number): number {
  const square = steps[start]?.move.to;
  let end = start;
  while (steps[end + 1]?.move.captured && steps[end + 1]?.move.to === square) end++;
  return steps[end]?.balance ?? 0;
}

export const piecesOf = (chess: Chess, color: Color) =>
  chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .filter((piece) => piece.color === color);

/**
 * Quem joga em `fen` ganha quanto capturando em `square`, se os dois lados trocarem ali enquanto
 * valer a pena? Só lances legais: peça cravada não captura e rei não entra em xeque.
 */
export function exchange(fen: string, square: Square): { gain: number; capture: Move | null } {
  const board = new Chess(fen);
  const attackers = board
    .attackers(square, board.turn())
    .map((from) => ({ from, value: VALUE[board.get(from)?.type ?? 'k'] || 100 })) // o rei captura por último
    .sort((a, b) => a.value - b.value);
  for (const { from } of attackers) {
    const [capture] = playLine(fen, [`${from}${square}`]).concat(playLine(fen, [`${from}${square}q`]));
    if (!capture?.captured || capture.captured === 'k') continue; // com a vez trocada, o rei pode estar em xeque
    const gain = materialOf(capture) - exchange(capture.after, square).gain;
    return gain > 0 ? { gain, capture } : { gain: 0, capture: null };
  }
  return { gain: 0, capture: null };
}

/** Peças adversárias que o lance passa a ameaçar: valem mais que o atacante ou estão sem defesa. */
export function threats(move: Move): { square: Square; type: PieceSymbol }[] {
  const board = new Chess(move.after);
  const before = new Chess(move.before);
  const enemy = otherSide(move.color);
  const value = VALUE[move.promotion ?? move.piece];
  return piecesOf(board, enemy)
    .filter(
      ({ square, type }) =>
        type !== 'p' &&
        board.attackers(square, move.color).includes(move.to) &&
        !before.attackers(square, move.color).includes(move.from) &&
        (type === 'k' || VALUE[type] > value || board.attackers(square, enemy).length === 0),
    )
    .map(({ square, type }) => ({ square, type }));
}

/** Ataque duplo confirmado: a peça ameaça dois alvos e, na própria linha, captura um deles a seguir. */
export function isFork(steps: Step[]): boolean {
  const fork = steps[0]?.move;
  const follow = steps[2]?.move;
  if (!fork || !follow?.captured || follow.from !== fork.to) return false;
  const targets = threats(fork);
  return targets.length >= 2 && targets.some(({ square }) => square === follow.to);
}

/** A mesma posição com a vez de `color`: mostra o que esse lado faria se pudesse jogar agora. */
export function withTurn(fen: string, color: Color): Chess {
  const parts = fen.split(' ');
  if (parts[1] !== color) parts[3] = '-';
  parts[1] = color;
  return new Chess(parts.join(' '));
}

/** Mate em um que `color` teria se fosse a sua vez. */
export const mateThreat = (fen: string, color: Color) =>
  withTurn(fen, color)
    .moves()
    .find((san) => san.endsWith('#'));

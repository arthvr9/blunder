import { Chess, type Move } from 'chess.js';

import type { Color, Game, GameReview, MoveQuality, MoveReview, PositionEval, Score } from '@/types';

import { explainMove, playLine } from './explain';
import { gameSummary, gameTips, type JudgedMove } from './narrative';
import { advantageSpans, classify, gameAccuracy, moveAccuracy, winPercent } from './score';

const PV_LIMIT = 8;

export function loadFen(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch {
    throw new Error('Posição inválida: o FEN não pôde ser lido.');
  }
}

const drawnEval = (fen: string, depth: number): PositionEval => ({
  fen,
  depth,
  score: { type: 'cp', value: 0 },
  lines: [],
});

/** Avaliação de posições que já acabaram; null quando ainda há jogo para a engine. */
export function terminalEval(chess: Chess, depth: number): PositionEval | null {
  const fen = chess.fen();
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return { fen, depth, score: { type: 'mate', moves: 0, winner }, lines: [] };
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return drawnEval(fen, depth);
  return null;
}

export type ParsedGame = {
  moves: Move[];
  clocks: (number | null)[];
  positions: string[]; // N lances = N+1 FENs
  /** Terminou por repetição ou 50 lances: a engine não vê isso, porque recebe só o FEN. */
  finalDraw: boolean;
};

export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    throw new Error('Não foi possível ler o PGN desta partida. Variantes como Chess960 não são suportadas.');
  }
  const moves = chess.history({ verbose: true });
  const first = moves[0];
  if (!first) throw new Error('Esta partida não tem lances para analisar.');
  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, comment]));
  return {
    moves,
    clocks: moves.map((move) => parseClock(comments.get(move.after) ?? '')),
    positions: [first.before, ...moves.map((move) => move.after)],
    finalDraw: chess.isDraw(),
  };
}

function parseClock(comment: string): number | null {
  const match = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(comment);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

/**
 * A busca às vezes aprova um lance e só vê a refutação na posição seguinte (o mate de Morphy depois
 * de 15... Nxd7, por exemplo). Se isso acontece com o lance jogado, vale a leitura posterior.
 */
export function correctEval(before: PositionEval, move: Move, after: PositionEval): PositionEval {
  const [first, ...others] = before.lines;
  if (first?.pv[0] !== move.lan || after.lines.length === 0) return before;
  const win = (score: Score) => winPercent(score, move.color);
  if (win(first.score) - win(after.score) <= 5) return before; // oscilação normal entre buscas
  const seen = { score: after.score, pv: [move.lan, ...(after.lines[0]?.pv ?? [])] };
  const lines = [...others, seen].sort((a, b) => win(b.score) - win(a.score));
  return { ...before, score: lines[0]?.score ?? after.score, lines };
}

export function reviewMove(input: {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  ply: number;
  clockSeconds: number | null;
  previous: Move | null;
}): JudgedMove {
  const { move, before, after, ply, clockSeconds, previous } = input;
  const winBefore = winPercent(before.score, move.color);
  const winAfter = winPercent(after.score, move.color);
  const loss = Math.max(0, winBefore - winAfter);
  const position = new Chess(move.before);
  const onlyMove = position.moves().length === 1;
  // Sem linhas depois do lance = fim de jogo; aí vale o resultado real, não a sugestão da engine
  // (ela não vê repetição e pode ter sugerido justamente o lance que empata).
  const isEngineMove = before.lines[0]?.pv[0] === move.lan && after.lines.length > 0;
  const threwStalemate = !onlyMove && winBefore >= 65 && new Chess(move.after).isStalemate();
  const quality = threwStalemate ? 'blunder' : classify(loss, isEngineMove, onlyMove);
  const { comment, tip, motif } = explainMove({ move, before, after, quality, onlyMove, previous });
  const review: MoveReview = {
    ply,
    color: move.color,
    san: move.san,
    uci: move.lan,
    fenBefore: move.before,
    fenAfter: move.after,
    scoreBefore: before.score,
    scoreAfter: after.score,
    winBefore,
    winAfter,
    // Oscilação da engine entre duas posições não conta contra quem jogou o melhor lance.
    accuracy: quality === 'best' ? 100 : moveAccuracy(loss),
    quality,
    alternatives: before.lines.flatMap(({ score, pv }) => {
      const line = playLine(before.fen, pv.slice(0, PV_LIMIT));
      const first = line[0];
      return first ? [{ san: first.san, uci: first.lan, score, pvSan: line.map((m) => m.san) }] : [];
    }),
    comment,
    tip,
    clockSeconds,
  };
  return { review, motif };
}

const emptyCounts = (): Record<MoveQuality, number> => ({
  best: 0,
  good: 0,
  inaccuracy: 0,
  mistake: 0,
  blunder: 0,
});

/** Monta a análise a partir das avaliações de cada posição (`evals[i]` = posição antes do lance i). */
export function buildReview(game: Game, parsed: ParsedGame, evals: PositionEval[], depth: number): GameReview {
  const corrected = [...evals];
  const at = (i: number): PositionEval => {
    const found = corrected[i];
    if (!found) throw new Error(`Faltou avaliar a posição ${i}.`);
    if (i !== parsed.moves.length || !parsed.finalDraw) return found;
    return drawnEval(found.fen, found.depth);
  };
  // Do fim para o começo: a correção de uma posição também vale para o lance que levou a ela.
  for (const [i, move] of [...parsed.moves.entries()].reverse()) {
    corrected[i] = correctEval(at(i), move, at(i + 1));
  }
  const judged = parsed.moves.map((move, i) =>
    reviewMove({
      move,
      before: at(i),
      after: at(i + 1),
      ply: i + 1,
      clockSeconds: parsed.clocks[i] ?? null,
      previous: parsed.moves[i - 1] ?? null,
    }),
  );
  const moves = judged.map(({ review }) => review);
  const wins = parsed.positions.map((_, i) => winPercent(at(i).score, 'w'));
  const counts: Record<Color, Record<MoveQuality, number>> = { w: emptyCounts(), b: emptyCounts() };
  for (const move of moves) counts[move.color][move.quality]++;
  const accuracy = { w: gameAccuracy(wins, moves, 'w'), b: gameAccuracy(wins, moves, 'b') };
  const spans = advantageSpans(wins.slice(1));
  const loss = (move: MoveReview) => move.winBefore - move.winAfter;

  return {
    gameId: game.id,
    depth,
    analyzedAt: Date.now(),
    initialFen: at(0).fen,
    initialScore: at(0).score,
    moves,
    accuracy,
    counts,
    spans,
    turningPoints: moves
      .filter((move) => move.quality !== 'best' && loss(move) >= 15)
      .sort((a, b) => loss(b) - loss(a))
      .slice(0, 5)
      .map((move) => move.ply)
      .sort((a, b) => a - b),
    summary: gameSummary(game, judged, spans),
    tips: { w: gameTips(game, judged, 'w', accuracy.w), b: gameTips(game, judged, 'b', accuracy.b) },
  };
}

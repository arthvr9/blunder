import { Chess, type Move } from 'chess.js';

import { AppError, both } from '@/i18n';
import {
  type Color,
  type Game,
  type GameReview,
  type MoveQuality,
  type MoveReview,
  type PositionEval,
  REVIEW_VERSION,
  type Score,
} from '@/types';

import { exchange, materialOf, playLine } from './board';
import { explainMove } from './explain';
import { gameSummary, gameTips, type JudgedMove } from './narrative';
import { type Book, EMPTY_BOOK, positionKey } from './openings';
import { estimateRating } from './rating';
import {
  advantageSpans,
  allowedMate,
  decideQuality,
  gameAccuracy,
  isFlawless,
  moveAccuracy,
  wastedChance,
  winPercent,
} from './score';
import { findSpecial, NO_PROBES, type Probes } from './special';
import { type Pick, picker } from './text';
import { abortError } from './uci';

const PV_LIMIT = 8;

export function loadFen(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch {
    throw new AppError(both('Posição inválida: o FEN não pôde ser lido.', 'Invalid position: the FEN could not be read.'));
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
    throw new AppError(
      both(
        'Não foi possível ler o PGN desta partida. Variantes como Chess960 não são suportadas.',
        "This game's PGN could not be read. Variants such as Chess960 are not supported.",
      ),
    );
  }
  const moves = chess.history({ verbose: true });
  const first = moves[0];
  if (!first) throw new AppError(both('Esta partida não tem lances para analisar.', 'This game has no moves to analyze.'));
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

/** O próprio lance entrega a peça que moveu ou permite um mate que não existia: é erro, não só chance perdida. */
function harmsItself(move: Move, after: PositionEval, previous: MoveReview): boolean {
  const matesMe = (score: Score) => score.type === 'mate' && score.winner !== move.color;
  if (matesMe(after.score) && !matesMe(previous.scoreBefore)) return true;
  const { gain, capture } = exchange(move.after, move.to);
  return after.lines[0]?.pv[0] === capture?.lan && gain - materialOf(move) >= 2;
}

export function reviewMove(input: {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  ply?: number;
  clockSeconds?: number | null;
  /** O lance do adversário antes deste, já julgado. Sem ele não há `miss`. */
  previous?: { move: Move; review: MoveReview } | null;
  book?: Book;
  probes?: Probes;
  pick?: Pick;
}): JudgedMove {
  const { move, before, after, ply = 1, clockSeconds = null, previous = null } = input;
  const { book = EMPTY_BOOK, probes = NO_PROBES, pick = picker() } = input;
  const winBefore = winPercent(before.score, move.color);
  const winAfter = winPercent(after.score, move.color);
  const loss = Math.max(0, winBefore - winAfter);
  const onlyMove = new Chess(move.before).moves().length === 1;
  const special = findSpecial({ move, before, after, previous: previous?.move ?? null }, probes);
  // A busca de antes já tinha olhado este lance sem ver mate: a diferença é só o horizonte dela.
  const overlooked = before.lines.some(({ pv, score }) => pv[0] === move.lan && score.type === 'cp');
  const opening = book.get(positionKey(move.after));
  const quality = decideQuality({
    loss,
    // Sem linhas depois do lance = fim de jogo; aí vale o resultado real, não a sugestão da engine
    // (ela não vê repetição e pode ter sugerido justamente o lance que empata).
    isEngineMove: before.lines[0]?.pv[0] === move.lan && after.lines.length > 0,
    onlyMove,
    threwStalemate: winBefore >= 65 && new Chess(move.after).isStalemate(),
    special: special?.quality ?? null,
    allowedMate: overlooked ? null : allowedMate(before.score, after.score, move.color),
    wastedChance:
      previous !== null &&
      wastedChance(previous.review.quality, 100 - previous.review.winBefore, winBefore, winAfter) &&
      !harmsItself(move, after, previous.review),
    // O livro tem até o mate do louco, mas quem dá mate merece mais que "teoria".
    inBook: opening !== undefined && !(after.score.type === 'mate' && after.score.moves === 0),
  });
  const { comment, tip, motif } = explainMove({
    move,
    before,
    after,
    quality,
    special,
    opening: opening ?? null,
    onlyMove,
    previous: previous?.move ?? null,
    pick,
  });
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
    accuracy: isFlawless(quality) ? 100 : moveAccuracy(loss),
    quality,
    alternatives: before.lines.flatMap(({ score, pv }) => {
      const line = playLine(before.fen, pv.slice(0, PV_LIMIT));
      const first = line[0];
      return first ? [{ san: first.san, uci: first.lan, score, pvSan: line.map((m) => m.san) }] : [];
    }),
    comment,
    tip,
    motif,
    clockSeconds,
  };
  return { review, motif };
}

const emptyCounts = (): Record<MoveQuality, number> => ({
  brilliant: 0,
  great: 0,
  tricky: 0,
  best: 0,
  good: 0,
  book: 0,
  inaccuracy: 0,
  mistake: 0,
  miss: 0,
  blunder: 0,
});

/** Avaliação de cada posição, já com o empate por regra e a correção de `correctEval`. */
function settleEvals(parsed: ParsedGame, evals: PositionEval[]): (i: number) => PositionEval {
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
  return at;
}

const SLICE_MS = 8; // meio quadro a 60 Hz

/**
 * Pausa para chamar entre lances: passado o tempo da fatia, devolve a thread à tela. MessageChannel em
 * vez de setTimeout, que o navegador atrasa para 1 s por chamada quando a aba está em segundo plano.
 */
function breather(signal?: AbortSignal): () => Promise<void> {
  let start = performance.now();
  return async () => {
    if (signal?.aborted) throw abortError();
    if (performance.now() - start < SLICE_MS) return;
    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        port1.close();
        resolve();
      };
      port2.postMessage(null);
    });
    start = performance.now();
  };
}

/** Posições a buscar para confirmar sacrifícios e ciladas. Costuma ser nenhuma ou uma por partida. */
export async function missingProbes(parsed: ParsedGame, evals: PositionEval[], signal?: AbortSignal): Promise<string[]> {
  const at = settleEvals(parsed, evals);
  const probes = { known: new Map<string, PositionEval>(), missing: new Set<string>() };
  const pause = breather(signal);
  for (const [i, move] of parsed.moves.entries()) {
    findSpecial({ move, before: at(i), after: at(i + 1), previous: parsed.moves[i - 1] ?? null }, probes);
    await pause();
  }
  return [...probes.missing];
}

/** Monta a análise a partir das avaliações de cada posição (`evals[i]` = posição antes do lance i). */
export async function buildReview(
  game: Game,
  parsed: ParsedGame,
  evals: PositionEval[],
  depth: number,
  book: Book = EMPTY_BOOK,
  probes: Probes = NO_PROBES,
  signal?: AbortSignal,
): Promise<GameReview> {
  const at = settleEvals(parsed, evals);
  const pick = picker();
  const judged: JudgedMove[] = [];
  const pause = breather(signal);
  for (const [i, move] of parsed.moves.entries()) {
    const previousMove = parsed.moves[i - 1];
    const previousReview = judged[i - 1]?.review;
    judged.push(
      reviewMove({
        move,
        before: at(i),
        after: at(i + 1),
        ply: i + 1,
        clockSeconds: parsed.clocks[i] ?? null,
        previous: previousMove && previousReview ? { move: previousMove, review: previousReview } : null,
        book,
        probes,
        pick,
      }),
    );
    await pause();
  }
  const moves = judged.map(({ review }) => review);
  const wins = parsed.positions.map((_, i) => winPercent(at(i).score, 'w'));
  const counts: Record<Color, Record<MoveQuality, number>> = { w: emptyCounts(), b: emptyCounts() };
  for (const move of moves) counts[move.color][move.quality]++;
  const accuracy = { w: gameAccuracy(wins, moves, 'w'), b: gameAccuracy(wins, moves, 'b') };
  const spans = advantageSpans(wins.slice(1));
  const loss = (move: MoveReview) => move.winBefore - move.winAfter;

  return {
    version: REVIEW_VERSION,
    gameId: game.id,
    depth,
    analyzedAt: Date.now(),
    initialFen: at(0).fen,
    initialScore: at(0).score,
    moves,
    accuracy,
    rating: { w: estimateRating(moves, 'w', game.timeClass), b: estimateRating(moves, 'b', game.timeClass) },
    counts,
    spans,
    turningPoints: moves
      .filter((move) => !isFlawless(move.quality) && loss(move) >= 15)
      .sort((a, b) => loss(b) - loss(a))
      .slice(0, 5)
      .map((move) => move.ply)
      .sort((a, b) => a - b),
    summary: gameSummary(game, judged, spans),
    tips: { w: gameTips(game, judged, 'w', accuracy.w), b: gameTips(game, judged, 'b', accuracy.b) },
  };
}

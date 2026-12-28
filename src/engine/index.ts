// API pública da engine. As telas importam SÓ daqui.
import type { Game, GameReview, MoveReview, PositionEval } from '@/types';

import { buildReview, correctEval, loadFen, parseGame, reviewMove, terminalEval } from './analysis';
import { MIN_ENGINE_ELO, pickHumanMove } from './coach';
import { playLine } from './explain';
import { Pool } from './pool';
import { abortError } from './uci';

export type EvaluateOptions = { depth?: number; multiPv?: number; signal?: AbortSignal };
export type AnalyzeOptions = {
  depth?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

const DEFAULT_DEPTH = 14;
const DEFAULT_MULTI_PV = 3;
const CACHE_SIZE = 40;

// Pools separados: o coach nunca espera atrás de uma análise de partida inteira.
const interactive = new Pool(1);
// A análise usa metade dos núcleos lógicos: sobra máquina para a interface e para o coach.
const batch = new Pool(Math.max(1, Math.min(8, Math.floor(navigator.hardwareConcurrency / 2))));

/** ~200 mil nós na profundidade 12, 400 mil na 14 e 1,6 milhão na 18: corta posições explosivas. */
const maxNodes = (depth: number) => Math.round(200_000 * 2 ** ((Math.max(depth, 10) - 12) / 2));

async function evaluateOn(pool: Pool, fen: string, options: EvaluateOptions): Promise<PositionEval> {
  const { depth = DEFAULT_DEPTH, multiPv = DEFAULT_MULTI_PV, signal } = options;
  const finished = terminalEval(loadFen(fen), depth);
  if (finished) return finished;
  // Sempre pelo menos 3 linhas: pedir menos mudaria a busca, e a dica poderia discordar do julgamento.
  const lineCount = Math.max(multiPv, DEFAULT_MULTI_PV);
  const request = { fen, go: `depth ${depth}`, maxNodes: maxNodes(depth), multiPv: lineCount, elo: null };
  const result = await pool.run(request, signal);
  const best = result.lines[0];
  if (!best) throw new Error('O Stockfish terminou sem avaliar a posição.');
  return { fen, depth: result.depth, score: best.score, lines: result.lines.slice(0, multiPv) };
}

const cache = new Map<string, PositionEval>();

/** Avalia uma posição. Rejeita com AbortError se `signal` abortar. */
export async function evaluate(fen: string, options: EvaluateOptions = {}): Promise<PositionEval> {
  if (options.signal?.aborted) throw abortError();
  const key = [fen, options.depth ?? DEFAULT_DEPTH, options.multiPv ?? DEFAULT_MULTI_PV].join('|');
  const result = cache.get(key) ?? (await evaluateOn(interactive, fen, options));
  // Recoloca no fim: o Map descarta sempre a posição usada há mais tempo.
  cache.delete(key);
  cache.set(key, result);
  const [oldest] = cache.keys();
  if (cache.size > CACHE_SIZE && oldest) cache.delete(oldest);
  return result;
}

/** Analisa a partida inteira, distribuindo posições entre workers. */
export async function analyzeGame(game: Game, options: AnalyzeOptions = {}): Promise<GameReview> {
  const { depth = DEFAULT_DEPTH, onProgress } = options;
  const parsed = parseGame(game.pgn);
  // A primeira falha cancela o resto, em vez de repetir o mesmo erro em cada posição.
  const failure = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, failure.signal]) : failure.signal;
  let done = 0;
  try {
    const evals = await Promise.all(
      parsed.positions.map(async (fen) => {
        const result = await evaluateOn(batch, fen, { depth, signal });
        if (!signal.aborted) onProgress?.(++done, parsed.positions.length);
        return result;
      }),
    );
    return buildReview(game, parsed, evals, depth);
  } catch (error) {
    failure.abort();
    throw error;
  }
}

/** Julga um único lance (coach e exercícios). Lança erro se o lance for ilegal. */
export async function judgeMove(
  fenBefore: string,
  uci: string,
  options: EvaluateOptions = {},
): Promise<MoveReview> {
  loadFen(fenBefore);
  const move = playLine(fenBefore, [uci])[0];
  if (!move) throw new Error(`Lance ilegal nesta posição: ${uci}.`);
  const after = await evaluate(move.after, options);
  const before = correctEval(await evaluate(fenBefore, options), move, after);
  return reviewMove({ move, before, after, ply: 1, clockSeconds: null, previous: null }).review;
}

/** Lance do coach para a força pedida (nível aproximado, 100–2800). Retorna UCI. */
export async function chooseMove(fen: string, elo: number, signal?: AbortSignal): Promise<string> {
  const chess = loadFen(fen);
  if (chess.moves().length === 0) throw new Error('A partida já terminou: não há lance a escolher.');
  if (elo >= MIN_ENGINE_ELO) {
    const limited = { fen, go: 'movetime 400', multiPv: 1, elo: Math.min(2800, Math.round(elo)) };
    return (await interactive.run(limited, signal)).bestMove;
  }
  const { lines } = await interactive.run({ fen, go: 'depth 6', maxNodes: maxNodes(14), multiPv: 256, elo: null }, signal);
  return pickHumanMove(chess, lines, elo);
}

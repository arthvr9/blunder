import { spawn } from 'node:child_process';

import { Chess } from 'chess.js';
import { afterAll, expect, it, vi } from 'vitest';

import { type Game, REVIEW_VERSION } from '@/types';

/** O mesmo Stockfish do navegador, rodando no Node atrás da interface de um Worker. */
class NodeWorker {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror = null;
  private process = spawn('node', ['node_modules/stockfish/bin/stockfish-19-lite-single.js']);
  private pending = '';

  constructor() {
    workers.push(this);
    this.process.stdout.on('data', (chunk: Buffer) => {
      const lines = (this.pending + chunk.toString()).split('\n');
      this.pending = lines.pop() ?? '';
      for (const data of lines) this.onmessage?.(new MessageEvent('message', { data: data.trim() }));
    });
  }
  postMessage(command: string) {
    this.process.stdin.write(`${command}\n`);
  }
  terminate() {
    this.process.kill();
  }
}
const workers: NodeWorker[] = [];

vi.stubGlobal('Worker', NodeWorker);
const { analyzeGame, chooseMove, evaluate, judgeMove, openingOf } = await import('./index');

afterAll(() => {
  for (const worker of workers) worker.terminate();
});

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE_IN_ONE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

const gameOf = (pgn: string): Game => ({
  id: 'partida',
  url: null,
  pgn,
  white: { username: 'a', rating: null },
  black: { username: 'b', rating: null },
  result: '1-0',
  termination: null,
  timeClass: null,
  timeControl: null,
  endTime: 0,
  opening: null,
  eco: null,
});

it('analisa uma partida curta de ponta a ponta', async () => {
  const progress: number[] = [];
  const review = await analyzeGame(gameOf('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'), {
    depth: 8,
    onProgress: (done) => progress.push(done),
  });
  expect(review.version).toBe(REVIEW_VERSION);
  expect(review.moves[0]).toMatchObject({ quality: 'book' });
  expect(await openingOf(review.moves)).toEqual({ eco: 'C20', name: "King's Pawn Game: Wayward Queen Attack" });
  expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(review.moves[5]).toMatchObject({ san: 'Nf6', quality: 'blunder' });
  expect(review.moves[5]?.comment.pt).toContain('Permite xeque-mate já na resposta: Qxf7#');
  expect(review.summary.pt).toContain('3... Nf6');
  expect(review.accuracy.w).toBeGreaterThan(review.accuracy.b);
}, 30_000);

it('reconhece o sacrifício do mate de Legal, com a busca extra da captura', async () => {
  const review = await analyzeGame(gameOf('1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0'));
  expect(review.moves[8]).toMatchObject({ san: 'Nxe5', quality: 'brilliant' });
  expect(review.moves[8]?.comment.en).toContain('after Bxd1, Bxf7+ starts a forced mate in 2');
  expect(await judgeMove(review.moves[8]?.fenBefore ?? '', 'f3e5')).toMatchObject({ quality: 'brilliant' });
}, 30_000);

it('cancela de verdade e não deixa a busca antiga vazar para a próxima', async () => {
  const controller = new AbortController();
  const endless = evaluate(START, { depth: 60, signal: controller.signal });
  setTimeout(() => controller.abort(), 300);
  await expect(endless).rejects.toMatchObject({ name: 'AbortError' });
  const next = await evaluate(MATE_IN_ONE, { depth: 8 });
  expect(next.score).toEqual({ type: 'mate', moves: 1, winner: 'w' });
  expect(next.lines[0]?.pv).toEqual(['h5f7']);
}, 30_000);

it('não trava numa posição explosiva e informa a profundidade alcançada', async () => {
  const fen = '2kr1b1r/ppp1p2p/5p2/6q1/2R4R/5N2/2NPPP2/2BQKB2 w - - 3 27';
  const result = await evaluate(fen, { depth: 14 });
  expect(result.lines).toHaveLength(3);
  expect(result.depth).toBeGreaterThanOrEqual(10);
  expect(result.depth).toBeLessThan(14);
}, 20_000);

it('a dica e o julgamento concordam, com qualquer número de linhas', async () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R b KQkq - 0 5';
  for (const multiPv of [1, 3]) {
    const hint = await evaluate(fen, { depth: 10, multiPv });
    await evaluate(START, { depth: 10 });
    expect(await judgeMove(fen, hint.lines[0]?.pv[0] ?? '', { depth: 10 })).toMatchObject({ quality: 'best' });
  }
}, 30_000);

it('volta à força total depois de um lance do coach', async () => {
  const moves = new Chess(START).moves({ verbose: true }).map((move) => move.lan);
  expect(moves).toContain(await chooseMove(START, 100));
  expect(moves).toContain(await chooseMove(START, 1500));
  const review = await judgeMove(MATE_IN_ONE, 'h5f7', { depth: 8 });
  expect(review).toMatchObject({ quality: 'best', comment: { pt: 'Xeque-mate.' } });
  await expect(judgeMove(START, 'e2e5')).rejects.toThrow('Lance ilegal');
}, 30_000);

it('não chama de melhor o lance que a posição seguinte desmente', async () => {
  // Morphy, 1858: 15... Nxd7 permite Qb8+ e Rd8#, e a busca feita antes do lance não vê.
  const fen = '4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15';
  const review = await judgeMove(fen, 'f6d7');
  expect(review.quality).not.toBe('best');
  expect(review.alternatives[0]?.san).toBe('Qxd7');
  expect(review.scoreAfter).toEqual({ type: 'mate', moves: 2, winner: 'w' });
}, 30_000);

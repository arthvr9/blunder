import { afterEach, expect, it, vi } from 'vitest';

import { saveGame, saveReview } from '@/data';
import { analyzeGame, openingOf } from '@/engine';
import { AppError, both } from '@/i18n';
import { REVIEW_VERSION, type Game, type GameReview } from '@/types';

import { analyzeNow, cancelAnalysis, enqueue, getQueue } from './queue';

vi.mock('@/data', () => ({ saveGame: vi.fn(), saveReview: vi.fn() }));
vi.mock('@/engine', () => ({ analyzeGame: vi.fn(), openingOf: vi.fn(async () => null) }));

const game = (id: string): Game => ({
  id,
  url: null,
  pgn: '1. e4 *',
  white: { username: 'a', rating: null },
  black: { username: 'b', rating: null },
  result: '*',
  termination: null,
  timeClass: null,
  timeControl: null,
  endTime: 0,
  opening: null,
  eco: null,
});
const counts = () => ({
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
const failed = both('falhou', 'failed');
const review = (gameId: string): GameReview => ({
  version: REVIEW_VERSION,
  gameId,
  depth: 1,
  analyzedAt: 0,
  initialFen: '',
  initialScore: { type: 'cp', value: 0 },
  moves: [],
  accuracy: { w: 0, b: 0 },
  rating: { w: null, b: null },
  counts: { w: counts(), b: counts() },
  spans: [],
  turningPoints: [],
  summary: both('', ''),
  tips: { w: [], b: [] },
});

/** Cada análise iniciada fica pendurada aqui até o teste decidir o fim dela. */
const started: { id: string; finish: () => void; fail: () => void }[] = [];
vi.mocked(analyzeGame).mockImplementation(
  ({ id }, { signal } = {}) =>
    new Promise((resolve, reject) => {
      const fail = () => reject(new AppError(failed));
      started.push({ id, finish: () => resolve(review(id)), fail });
      signal?.addEventListener('abort', () => reject(signal.reason));
    }),
);
const flush = () => new Promise((resolve) => setTimeout(resolve));
const end = async (how: 'finish' | 'fail' = 'finish') => {
  started.at(-1)?.[how]();
  await flush();
};
const order = () => started.map(({ id }) => id);
const waiting = () => getQueue().jobs.map((job) => job.game.id);

afterEach(async () => {
  cancelAnalysis();
  await flush();
  started.length = 0;
  vi.mocked(saveReview).mockClear();
});

it('analisa uma por vez, na ordem, sem repetir partidas', async () => {
  enqueue([game('a'), game('b')], 14);
  enqueue([game('b'), game('a'), game('c')], 14);
  analyzeNow(game('a'), 14); // já está rodando: não recomeça
  expect(order()).toEqual(['a']);
  await end();
  expect(order()).toEqual(['a', 'b']);
  await end();
  await end();
  expect(order()).toEqual(['a', 'b', 'c']);
  expect(getQueue()).toMatchObject({ jobs: [], finished: 3 });
});

it('a partida aberta passa na frente e a interrompida volta depois', async () => {
  enqueue([game('a'), game('b'), game('c')], 14);
  analyzeNow(game('c'), 14);
  await flush();
  expect(waiting()).toEqual(['c', 'a', 'b']);
  await end();
  await end();
  await end();
  expect(order()).toEqual(['a', 'c', 'a', 'b']);
  expect(vi.mocked(saveReview).mock.calls.map(([saved]) => saved.gameId)).toEqual(['c', 'a', 'b']);
});

it('cancelar não salva: uma só segue para a próxima, todas esvazia a fila', async () => {
  enqueue([game('a'), game('b'), game('c')], 14);
  cancelAnalysis('a');
  await flush();
  expect(waiting()).toEqual(['b', 'c']);
  cancelAnalysis();
  await flush();
  expect(waiting()).toEqual([]);
  expect(order()).toEqual(['a', 'b']);
  expect(saveReview).not.toHaveBeenCalled();
});

it('um erro fica registrado, não trava a fila e some ao tentar de novo', async () => {
  enqueue([game('a'), game('b')], 14);
  await end('fail');
  expect(getQueue().errors).toMatchObject({ a: { game: { id: 'a' }, message: failed } });
  expect(waiting()).toEqual(['b']);
  analyzeNow(game('a'), 14);
  expect(getQueue().errors).toEqual({});
});

it('dá nome à abertura só quando a partida veio sem', async () => {
  vi.mocked(openingOf).mockResolvedValueOnce({ eco: 'C50', name: 'Italian Game' });
  enqueue([game('sem'), { ...game('com'), opening: 'Grob Opening' }], 1);
  await end();
  await end();
  const saved = vi.mocked(saveGame).mock.calls.slice(-2).map(([{ opening }]) => opening);
  expect(saved).toEqual(['Italian Game', 'Grob Opening']);
});

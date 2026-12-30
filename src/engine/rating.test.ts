import { expect, it } from 'vitest';

import type { MoveReview } from '@/types';

import { estimateRating } from './rating';

/** Lances das brancas numa posição igual, cada um perdendo `losses[i]` centipeões. */
const game = (losses: number[]): MoveReview[] =>
  losses.map((loss, i) => ({
    ply: 2 * i + 1,
    color: 'w',
    san: 'a3',
    uci: 'a2a3',
    fenBefore: '',
    fenAfter: '',
    scoreBefore: { type: 'cp', value: 0 },
    scoreAfter: { type: 'cp', value: -loss },
    winBefore: 50,
    winAfter: 50,
    accuracy: 100,
    quality: 'good',
    alternatives: [],
    comment: { pt: '', en: '' },
    tip: null, motif: null,
    clockSeconds: null,
  }));
const estimate = (losses: number[]) => estimateRating(game(losses), 'w', null);
const repeat = (loss: number, count = 30) => Array<number>(count).fill(loss);

it('jogar melhor nunca baixa a estimativa', () => {
  const values = [1000, 300, 150, 80, 40, 20, 10, 0].map((loss) => estimate(repeat(loss))?.value ?? NaN);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  // Melhorar um único lance, em qualquer fase, também não.
  const losses = repeat(60);
  const before = estimate(losses)?.value ?? NaN;
  for (const i of losses.keys()) expect(estimate(losses.with(i, 0))?.value).toBeGreaterThanOrEqual(before);
});

it('fica entre 100 e 3000, em múltiplos de 50, com o valor dentro da faixa', () => {
  for (const loss of [0, 30, 90, 1000]) {
    for (const count of [8, 30, 120]) {
      const { value, low, high } = estimate(repeat(loss, count)) ?? { value: NaN, low: NaN, high: NaN };
      expect([low, value, high]).toEqual([low, value, high].sort((a, b) => a - b));
      expect(low).toBeGreaterThanOrEqual(100);
      expect(high).toBeLessThanOrEqual(3000);
      for (const n of [value, low, high]) expect(n % 50).toBe(0);
    }
  }
});

it('não estima com lances de menos, nem conta posições já decididas', () => {
  expect(estimate(repeat(20, 7))).toBeNull();
  expect(estimate(repeat(20, 8))).not.toBeNull();
  expect(estimateRating(game(repeat(20)), 'b', null)).toBeNull();
  const decided = game(repeat(20)).map((move) => ({ ...move, winBefore: 99 }));
  expect(estimateRating(decided, 'w', null)).toBeNull();
});

it('no mesmo jogo, menos tempo vale mais', () => {
  const [bullet, blitz, rapid] = (['bullet', 'blitz', 'rapid'] as const).map(
    (pace) => estimateRating(game(repeat(40)), 'w', pace)?.value ?? NaN,
  );
  expect(bullet).toBeGreaterThan(blitz ?? NaN);
  expect(blitz).toBeGreaterThan(rapid ?? NaN);
});

it('reconhece o nível de partidas típicas', () => {
  // Quantis 10, 30, 50, 70 e 90 da perda por lance (6 a 15) na amostra: abaixo de 400 e acima de 2300.
  const cycle = (losses: number[]) => Array.from({ length: 30 }, (_, i) => losses[i % losses.length] ?? 0);
  expect(estimate(cycle([0, 13, 70, 164, 475]))?.value).toBeLessThan(700);
  expect(estimate(cycle([0, 0, 5, 24, 75]))?.value).toBeGreaterThan(1900);
});

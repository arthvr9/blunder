import { expect, it } from 'vitest';

import { both } from '@/i18n';
import type { MoveReview } from '@/types';

import { buildSession, isSolution, situation, type TrainingItem } from './session';

const move: MoveReview = {
  ply: 1, color: 'w', san: 'e4', uci: 'e2e4', fenBefore: '', fenAfter: '',
  scoreBefore: { type: 'cp', value: 0 }, scoreAfter: { type: 'cp', value: 0 },
  winBefore: 50, winAfter: 50, accuracy: 0, quality: 'blunder', alternatives: [],
  comment: both('', ''), tip: null, motif: null, clockSeconds: null,
};
const item = (gameId: string, ply: number, attempts = 0): TrainingItem => ({
  exercise: { id: `${gameId}:${ply}`, gameId, opponent: 'x', endTime: 0, move },
  progress: { attempts, solvedAt: null },
});

it('alterna partidas, deixa os já tentados por último e limita a rodada', () => {
  const items = [item('a', 1), item('a', 3), item('a', 5, 2), item('b', 2), item('b', 4)];
  expect(buildSession(items).map(({ id }) => id)).toEqual(['a:1', 'b:2', 'a:3', 'b:4', 'a:5']);
  expect(buildSession(Array.from({ length: 30 }, (_, i) => item('c', i)))).toHaveLength(10);
});

it('aceita os lances bons e recusa imprecisão, erro e chance perdida', () => {
  const qualities = ['brilliant', 'great', 'tricky', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const;
  expect(qualities.filter((quality) => isSolution({ quality }))).toEqual(qualities.slice(0, 6));
});

it('conta como estava a posição sem entregar o mate', () => {
  expect(situation({ winBefore: 100, quality: 'mistake' }).en).toBe('You were winning.');
  expect(situation({ winBefore: 50, quality: 'blunder' }).pt).toBe('O jogo estava igual.');
  expect(situation({ winBefore: 90, quality: 'miss' }).pt).toContain('acabado de errar');
});

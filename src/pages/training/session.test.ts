import { expect, it } from 'vitest';

import type { MoveReview } from '@/types';

import { buildSession, withoutSpoilers, type TrainingItem } from './session';

const move: MoveReview = {
  ply: 1, color: 'w', san: 'e4', uci: 'e2e4', fenBefore: '', fenAfter: '',
  scoreBefore: { type: 'cp', value: 0 }, scoreAfter: { type: 'cp', value: 0 },
  winBefore: 50, winAfter: 50, accuracy: 0, quality: 'blunder', alternatives: [],
  comment: '', tip: null, clockSeconds: null,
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

it('tira do comentário só o que entrega a resposta', () => {
  const numbers = 'Antes: igualdade. Depois: vantagem das pretas (3,0 peões).';
  expect(withoutSpoilers(`Coloca o cavalo em d4 sem defesa: exd4 captura de graça. ${numbers} Melhor era d4.`, ['d4']))
    .toBe(`Coloca o cavalo em d4 sem defesa: exd4 captura de graça. ${numbers}`);
  expect(withoutSpoilers(`Deixou passar xeque-mate em um lance: Qxh7#. ${numbers}`, ['Qxh7#'])).toBe(numbers);
  expect(withoutSpoilers('Melhor era exd8=Q+.', ['exd8=Q+'])).toBe('');
});

import { expect, test } from 'vitest';

import type { Color, Game, GameReview, Motif, MoveReview } from '@/types';

import { byColor, byOpening, habits, movingAverage, playedBy, weakSpot } from './stats';

const DAY = 86_400_000;
const NOW = 100 * DAY;

function played(
  id: string,
  {
    side = 'w' as Color,
    result = '1-0' as Game['result'],
    opening = 'Italian Game',
    daysAgo = 0,
    motifs = [] as Motif[],
    pgn = '',
  } = {},
) {
  const me = { username: 'Ana', rating: 900 };
  const other = { username: 'Bia', rating: 900 };
  const game = {
    id,
    result,
    opening,
    pgn,
    endTime: NOW - daysAgo * DAY,
    white: side === 'w' ? me : other,
    black: side === 'w' ? other : me,
  } as Game;
  const moves = [
    ...motifs.map((motif, i) => ({ ply: i * 2 + 1, color: side, quality: 'blunder', motif })),
    // Erro do adversário e imprecisão não contam.
    { ply: 90, color: side === 'w' ? 'b' : 'w', quality: 'blunder', motif: 'castling' },
    { ply: 91, color: side, quality: 'inaccuracy', motif: 'castling' },
  ] as MoveReview[];
  const review = { moves, accuracy: { w: 80, b: 60 }, rating: { w: null, b: null } } as GameReview;
  return { game, review };
}

test('playedBy fica só com as partidas do usuário, sem as do coach', () => {
  const list = [played('a'), played('coach', { pgn: '[Event "Blunder coach"]\n\n1. e4' })];
  expect(playedBy('ana', list).map(({ game }) => game.id)).toEqual(['a']);
  expect(playedBy('caio', list)).toEqual([]);
  expect(playedBy(null, list)).toEqual([]);
});

test('soma pontos por cor e por família de abertura', () => {
  const list = playedBy('ana', [
    played('a', { opening: 'Italian Game: Two Knights' }),
    played('b', { opening: 'Italian Game Two Knights Defense', result: '1/2-1/2' }),
    played('c', { side: 'b', opening: 'French Defense' }),
    played('d', { side: 'b', result: '*', opening: 'French Defense' }),
  ]);
  expect(byColor(list)).toEqual([
    { color: 'w', record: { games: 2, points: 1.5, accuracy: 80 } },
    { color: 'b', record: { games: 1, points: 0, accuracy: 60 } },
  ]);
  expect(byOpening(list).map(({ name, record }) => [name, record.games])).toEqual([
    ['Italian Game', 2],
    ['French Defense', 1],
  ]);
});

test('habits conta partidas antes de repetições e aponta o caso mais recente', () => {
  const list = playedBy('ana', [
    played('a', { motifs: ['hanging'] }),
    played('b', { motifs: ['allowedFork', 'allowedFork', 'allowedFork', 'hanging'] }),
  ]);
  expect(habits(list)).toEqual([
    { motif: 'hanging', games: 2, times: 2, latest: { gameId: 'a', ply: 1 } },
    { motif: 'allowedFork', games: 1, times: 3, latest: { gameId: 'b', ply: 1 } },
  ]);
});

test('weakSpot olha a semana e, com poucas partidas nela, as últimas 10', () => {
  const old = played('velha', { daysAgo: 20, motifs: ['allowedMate'] });
  const one = playedBy('ana', [played('a', { motifs: ['other'] }), old]);
  expect(weakSpot(one, NOW)).toMatchObject({
    habit: { motif: 'allowedMate' },
    games: 2,
    thisWeek: false,
  });
  const week = ['a', 'b', 'c'].map((id) => played(id, { motifs: ['hanging'] }));
  expect(weakSpot(playedBy('ana', [...week, old]), NOW)).toMatchObject({
    habit: { motif: 'hanging', games: 3 },
    games: 3,
    thisWeek: true,
  });
  expect(weakSpot([], NOW)).toBeNull();
});

test('movingAverage usa só o que já passou', () => {
  expect(movingAverage([10, 20, 60, 100], 2)).toEqual([10, 15, 40, 80]);
});

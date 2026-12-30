import { Chess } from 'chess.js';
import { expect, test } from 'vitest';

import { both } from '@/i18n';
import type { GameReview, MoveQuality, MoveReview, Score } from '@/types';

import { annotatedPgn, pgnFileName } from './export';
import { gameFromPgn } from './index';

const PGN = `[White "Ana"]
[Black "Bia"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1`;

const cp = (value: number): Score => ({ type: 'cp', value });
const PLIES: [MoveQuality, Score, number | null][] = [
  ['good', cp(-35), 59.9],
  ['best', cp(-40), 3661],
  ['blunder', { type: 'mate', moves: 1, winner: 'b' }, null],
  ['best', { type: 'mate', moves: 0, winner: 'b' }, null],
];

const moves: MoveReview[] = (() => {
  const chess = new Chess();
  chess.loadPgn(PGN);
  return chess.history({ verbose: true }).map((move, i) => {
    const [quality, scoreAfter, clockSeconds] = PLIES[i] ?? ['good', cp(0), null];
    const lost = quality === 'blunder';
    return {
      ply: i + 1,
      color: move.color,
      san: move.san,
      uci: move.lan,
      fenBefore: move.before,
      fenAfter: move.after,
      scoreBefore: cp(0),
      scoreAfter,
      winBefore: 50,
      winAfter: lost ? 0 : 50,
      accuracy: 100,
      quality,
      alternatives: lost
        ? [{ san: 'd4', uci: 'd2d4', score: cp(-30), pvSan: ['d4', 'exd4', 'Qxd4'] }]
        : [],
      comment: both('Permite {mate}.', 'Allows mate.'),
      tip: null, motif: null,
      clockSeconds,
    };
  });
})();

const game = { ...gameFromPgn(PGN), endTime: Date.UTC(2026, 11, 28) };
const none = {
  brilliant: 0, great: 0, tricky: 0, best: 0, good: 0,
  book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0,
};
const review: GameReview = {
  version: 2,
  gameId: game.id,
  depth: 1,
  analyzedAt: 0,
  initialFen: '',
  initialScore: cp(0),
  moves,
  accuracy: { w: 12.34, b: 100 },
  rating: { w: { value: 150, low: 100, high: 400 }, b: null },
  counts: { w: none, b: none },
  spans: [],
  turningPoints: [],
  summary: both('', ''),
  tips: { w: [], b: [] },
};

test('annotatedPgn grava símbolo, avaliação, relógio, comentário e linha melhor', () => {
  const text = annotatedPgn(game, review);
  expect(text.split('\n\n')[1]).toBe(
    [
      '1. f3 {[%eval -0.35] [%clk 0:00:59.9]}',
      '1... e5 {[%eval -0.40] [%clk 1:01:01]}',
      '2. g4 $4 {[%eval #-1] Permite mate.} (2. d4 exd4 3. Qxd4)',
      '2... Qh4#',
      '0-1',
      '',
    ].join('\n'),
  );
});

test('o PGN exportado volta a abrir, com os mesmos lances e nomes', () => {
  const chess = new Chess();
  chess.loadPgn(annotatedPgn(game, review));
  expect(chess.history()).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
  expect(chess.getHeaders()).toMatchObject({
    Black: 'Bia',
    Result: '0-1',
    WhiteAccuracy: '12.3',
    WhiteEstimatedElo: '150',
  });
  expect(chess.getHeaders().BlackEstimatedElo).toBeUndefined();
});

test('pgnFileName não deixa passar caracteres de caminho', () => {
  expect(pgnFileName({ ...game, white: { username: '../José A.', rating: null } })).toBe(
    'José-A-vs-Bia-2026-12-28.pgn',
  );
});

import { Chess, DEFAULT_POSITION } from 'chess.js';
import { expect, test } from 'vitest';

import { playMove, toAlternatives, toPlayed } from './variation';

const chess = new Chess();
for (const san of ['e4', 'e5', 'Nf3']) chess.move(san);
const game = chess.history({ verbose: true }).map((move, index) => toPlayed(move, index + 1));
const afterE4 = game[0]?.fenAfter ?? '';

test('o próximo lance da partida só avança; outro abre uma variante', () => {
  const at = { from: 1, fen: afterE4, variation: null };
  expect(playMove(game, at, { from: 'e7', to: 'e5' })).toEqual({ ply: 2, variation: null });

  const opened = playMove(game, at, { from: 'c7', to: 'c5' });
  expect(opened).toMatchObject({ ply: 1, variation: { base: 1, at: 1 } });
  expect(opened.variation?.moves).toMatchObject([{ ply: 2, san: 'c5', color: 'b' }]);
});

test('dentro da variante: repete o próximo lance dela ou troca o resto', () => {
  const first = playMove(
    game,
    { from: 1, fen: afterE4, variation: null },
    { from: 'c7', to: 'c5' },
  ).variation;
  const fen = first?.moves[0]?.fenAfter ?? '';
  const longer = playMove(game, { from: 1, fen, variation: first }, { from: 'g1', to: 'f3' });
  expect(longer.variation).toMatchObject({ at: 2, moves: [{ san: 'c5' }, { san: 'Nf3', ply: 3 }] });

  const back = longer.variation && { ...longer.variation, at: 1 };
  const same = playMove(game, { from: 1, fen, variation: back }, { from: 'g1', to: 'f3' });
  expect(same.variation).toEqual(longer.variation);
  const other = playMove(game, { from: 1, fen, variation: back }, { from: 'd2', to: 'd4' });
  expect(other.variation).toMatchObject({ at: 2, moves: [{ san: 'c5' }, { san: 'd4' }] });
});

test('depois do último lance da partida dá para seguir, e promoção guarda a peça', () => {
  const end = playMove(
    game,
    { from: 3, fen: game[2]?.fenAfter ?? '', variation: null },
    { from: 'b8', to: 'c6' },
  );
  expect(end).toMatchObject({ ply: 3, variation: { base: 3, moves: [{ san: 'Nc6', ply: 4 }] } });

  const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
  const promoted = playMove(
    [],
    { from: 0, fen, variation: null },
    { from: 'a7', to: 'a8', promotion: 'n' },
  );
  expect(promoted.variation?.moves[0]).toMatchObject({ uci: 'a7a8n', san: 'a8=N' });
});

test('linhas da engine viram alternativas em notação', () => {
  const lines = [{ score: { type: 'cp' as const, value: 30 }, pv: ['e2e4', 'e7e5', 'g1f3'] }];
  expect(toAlternatives(DEFAULT_POSITION, lines)).toEqual([
    { san: 'e4', uci: 'e2e4', score: lines[0]?.score, pvSan: ['e4', 'e5', 'Nf3'] },
  ]);
  expect(toAlternatives(DEFAULT_POSITION, [])).toEqual([]);
});

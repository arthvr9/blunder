import { Chess } from 'chess.js';
import { expect, it } from 'vitest';

import { soundFor } from './sound';

function last(moves: string) {
  const chess = new Chess();
  for (const san of moves.split(' ')) chess.move(san);
  const move = chess.history({ verbose: true }).at(-1);
  if (!move) throw new Error('sem lances');
  return { before: move.before, after: move.after, move: { from: move.from, to: move.to } };
}

it.each([
  ['e4', 'move'],
  ['e4 d5 exd5', 'capture'],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5 O-O', 'castle'],
  ['e4 f5 Qh5+', 'check'],
  ['f3 e5 g4 Qh4#', 'end'],
])('%s soa como %s', (moves, sound) => {
  const { before, after, move } = last(moves);
  expect(soundFor(before, after, move)).toBe(sound);
});

it('voltar uma captura ou um roque soa como lance comum', () => {
  const capture = last('e4 d5 exd5');
  expect(soundFor(capture.after, capture.before, null)).toBe('move');
  // Volta do lance seguinte para a posição logo depois do roque.
  const castle = last('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O');
  const next = last('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O a6');
  expect(soundFor(next.after, castle.after, castle.move)).toBe('move');
});

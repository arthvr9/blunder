import { Chess } from 'chess.js';
import { expect, it } from 'vitest';

import { flightTime, movePieces, type BoardPiece } from './boardPieces';

function play(moves: string): { before: BoardPiece[]; after: BoardPiece[] } {
  const chess = new Chess();
  let before: BoardPiece[] = [];
  let after = movePieces([], chess.fen());
  for (const san of moves.split(' ')) {
    const move = chess.move(san);
    before = after;
    after = movePieces(before, move.after, move);
  }
  return { before, after };
}
const at = (pieces: BoardPiece[], square: string) =>
  pieces.find((piece) => piece.square === square && !piece.gone);

it('no roque, rei e torre andam juntos e o resto fica parado', () => {
  const { before, after } = play('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O');
  expect(at(after, 'g1')?.id).toBe(at(before, 'e1')?.id);
  expect(at(after, 'f1')?.id).toBe(at(before, 'h1')?.id);
  expect(after.filter(({ ms }) => ms > 0)).toHaveLength(2);
});

it('na captura, a peça tomada fica só até a próxima posição', () => {
  const { before, after } = play('e4 d5 exd5');
  expect(at(after, 'd5')?.id).toBe(at(before, 'e4')?.id);
  expect(after.filter(({ gone }) => gone)).toMatchObject([
    { square: 'd5', color: 'b', ms: flightTime(after) },
  ]);
  expect(play('e4 d5 exd5 Qxd5 Nc3').after.filter(({ gone }) => gone)).toHaveLength(0);
});

it('na promoção, o peão vira a dama sem trocar de identidade', () => {
  const { before, after } = play('a4 b5 axb5 a6 bxa6 Nc6 a7 Nb8 axb8=Q');
  expect(at(after, 'b8')).toMatchObject({ id: at(before, 'a7')?.id, type: 'q' });
});

it('um salto qualquer termina na posição certa, na mesma ordem de ids', () => {
  const start = movePieces([], new Chess().fen());
  const chess = new Chess();
  for (const san of 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3'.split(' ')) chess.move(san);
  const after = movePieces(start, chess.fen()).filter(({ gone }) => !gone);
  const squares = chess.board().flat().filter((piece) => piece !== null);
  expect(after).toHaveLength(squares.length);
  for (const { square, type, color } of squares) {
    expect(at(after, square)).toMatchObject({ type, color });
  }
  expect(after.map(({ id }) => id)).toEqual(after.map(({ id }) => id).toSorted((a, b) => a - b));
});

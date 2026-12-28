import type { Color, PieceSymbol, Square } from 'chess.js';

export type BoardPiece = {
  id: number;
  color: Color;
  type: PieceSymbol;
  square: Square;
  /** Duração do último movimento; 0 = já estava aí. */
  ms: number;
  /** Capturada: some enquanto a outra peça chega, e sai da lista na próxima posição. */
  gone: boolean;
};

const FILES = 'abcdefgh';

/** Coluna e fileira de 0 a 7, com a8 em 0,0. */
export const cellOf = (square: string): { col: number; row: number } => ({
  col: FILES.indexOf(square.charAt(0)),
  row: 8 - Number(square.charAt(1)),
});

export const squareAt = (col: number, row: number) => `${FILES.charAt(col)}${8 - row}` as Square;

type Placed = Pick<BoardPiece, 'color' | 'type' | 'square'>;

function readPlacement(fen: string): Placed[] {
  const placed: Placed[] = [];
  (fen.split(' ')[0] ?? '').split('/').forEach((rank, row) => {
    let col = 0;
    for (const char of rank) {
      if (/\d/.test(char)) col += Number(char);
      else {
        const type = char.toLowerCase() as PieceSymbol;
        placed.push({ color: char === type ? 'b' : 'w', type, square: squareAt(col, row) });
        col += 1;
      }
    }
  });
  return placed;
}

function distance(from: string, to: string): number {
  const [a, b] = [cellOf(from), cellOf(to)];
  return Math.hypot(a.col - b.col, a.row - b.row);
}

/** Casas longe demoram mais, mas pouco: o olho acompanha sem esperar. */
const flight = (from: string, to: string) => Math.round(130 + 16 * distance(from, to));

/**
 * Leva as peças para a posição de `fen` mantendo a identidade de cada uma, para que o CSS
 * anime só o que mudou de casa. Vale para qualquer salto: lance, volta, roque, clique distante.
 */
export function movePieces(
  previous: BoardPiece[],
  fen: string,
  lastMove?: { from: string; to: string } | null,
  animate = true,
): BoardPiece[] {
  const old = previous.filter((piece) => !piece.gone);
  const next: BoardPiece[] = [];
  let id = previous.reduce((max, piece) => Math.max(max, piece.id), 0);

  const take = (index: number, target: Placed) => {
    const [piece] = old.splice(index, 1);
    if (!piece) return;
    const ms = animate && piece.square !== target.square ? flight(piece.square, target.square) : 0;
    next.push({ ...piece, ...target, ms });
  };

  const moved = readPlacement(fen).filter((target) => {
    const index = old.findIndex(
      ({ square, color, type }) =>
        square === target.square && color === target.color && type === target.type,
    );
    if (index < 0) return true;
    take(index, target);
    return false;
  });

  for (const target of moved) {
    // O lance informado manda: é o que liga o peão à dama em que ele se transformou.
    let index = old.findIndex(
      ({ square, color }) =>
        lastMove?.to === target.square && lastMove.from === square && color === target.color,
    );
    if (index < 0) {
      let nearest = Infinity;
      old.forEach((piece, candidate) => {
        if (piece.color !== target.color || piece.type !== target.type) return;
        const far = distance(piece.square, target.square);
        if (far < nearest) [nearest, index] = [far, candidate];
      });
    }
    if (index >= 0) take(index, target);
    else next.push({ ...target, id: ++id, ms: 0, gone: false });
  }

  const ms = flightTime(next);
  if (animate) next.push(...old.map((piece) => ({ ...piece, ms, gone: true })));
  // A ordem no DOM não pode mudar: mover um nó interrompe a transição dele.
  return next.sort((a, b) => a.id - b.id);
}

/** Quando a última peça pousa. */
export const flightTime = (pieces: BoardPiece[]): number =>
  pieces.reduce((max, piece) => Math.max(max, piece.ms), 0);

import { Chess, type PieceSymbol, type Square } from 'chess.js';

import { describeMove } from '@/components/notation';

const YOUR_PIECE: Record<PieceSymbol, string> = {
  k: 'seu rei',
  q: 'sua dama',
  r: 'sua torre',
  b: 'seu bispo',
  n: 'seu cavalo',
  p: 'seu peão',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type Hint = {
  /** Casa da peça que deve se mexer. */
  square: string;
  to: string;
  /** Primeira pista: não diz para onde a peça vai. */
  clue: string;
  san: string;
  /** O lance por extenso. */
  answer: string;
};

/** Dica em dois níveis a partir do melhor lance (UCI) da posição. */
export function hintFor(fen: string, bestUci: string): Hint {
  const chess = new Chess(fen);
  const me = chess.turn();
  const enemy = me === 'w' ? 'b' : 'w';
  const wasInCheck = chess.inCheck();
  const underAttack = (square: Square) => chess.attackers(square, enemy).length > 0;
  const loose = chess
    .board()
    .flat()
    .find(
      (piece) =>
        piece?.color === me &&
        piece.type !== 'k' &&
        piece.type !== 'p' &&
        underAttack(piece.square) &&
        chess.attackers(piece.square, me).length === 0,
    );
  const move = chess.move({
    from: bestUci.slice(0, 2),
    to: bestUci.slice(2, 4),
    promotion: bestUci[4],
  });

  const situation = move.san.endsWith('#')
    ? 'Você pode dar xeque-mate agora.'
    : wasInCheck
      ? 'Seu rei está em xeque, e o lance precisa resolver isso.'
      : move.captured
        ? 'Há uma boa captura nesta posição.'
        : loose
          ? `${capitalize(YOUR_PIECE[loose.type])} em ${loose.square} está sob ataque e sem defesa.`
          : move.san.endsWith('+')
            ? 'Há um bom xeque nesta posição.'
            : '';
  return {
    square: move.from,
    to: move.to,
    clue: `${situation} Procure um lance com ${YOUR_PIECE[move.piece]} em ${move.from}.`.trim(),
    san: move.san,
    answer: `${describeMove(move.san)}.`,
  };
}

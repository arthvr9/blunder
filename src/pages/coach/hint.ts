import { Chess, type PieceSymbol, type Square } from 'chess.js';

import { both, type Localized } from '@/i18n';

const YOUR_PIECE: Record<PieceSymbol, Localized> = {
  k: both('seu rei', 'your king'),
  q: both('sua dama', 'your queen'),
  r: both('sua torre', 'your rook'),
  b: both('seu bispo', 'your bishop'),
  n: both('seu cavalo', 'your knight'),
  p: both('seu peão', 'your pawn'),
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export type Hint = {
  /** Casa da peça que deve se mexer. */
  square: string;
  to: string;
  san: string;
  /** Primeira pista: não diz para onde a peça vai. */
  clue: Localized;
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

  const situation = (): Localized | null => {
    if (move.san.endsWith('#')) {
      return both('Você pode dar xeque-mate agora.', 'You have checkmate right now.');
    }
    if (wasInCheck) {
      return both('Seu rei está em xeque: cuide disso primeiro.', 'Your king is in check: deal with that first.');
    }
    if (move.captured) return both('Tem uma boa captura aqui.', 'There’s a good capture here.');
    if (loose) {
      const piece = YOUR_PIECE[loose.type];
      return both(
        `${capitalize(piece.pt)} em ${loose.square} está sob ataque e sem defesa.`,
        `${capitalize(piece.en)} on ${loose.square} is under attack with nothing defending it.`,
      );
    }
    return move.san.endsWith('+') ? both('Tem um bom xeque aqui.', 'There’s a good check here.') : null;
  };
  const before = situation();
  const piece = YOUR_PIECE[move.piece];
  return {
    square: move.from,
    to: move.to,
    san: move.san,
    clue: both(
      `${before ? `${before.pt} ` : ''}Procure um lance com ${piece.pt} em ${move.from}.`,
      `${before ? `${before.en} ` : ''}Look for a move with ${piece.en} on ${move.from}.`,
    ),
  };
}

import type { MoveQuality, MoveReview } from '@/types';

const FIGURINES: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };

/**
 * Troca a letra da peça pela figura em qualquer texto com SAN ("Nf3" vira "♘f3").
 * Evita a confusão entre R de rook (torre) e R de rei.
 */
export function figurine(text: string): string {
  return text
    .replace(/\b[KQRBN](?=[a-h]?[1-8]?x?[a-h][1-8])/g, (letter) => FIGURINES[letter] ?? letter)
    .replace(/=([QRBN])/g, (_, letter: string) => `=${FIGURINES[letter] ?? letter}`);
}

const PIECES: Record<string, string> = {
  K: 'rei',
  Q: 'dama',
  R: 'torre',
  B: 'bispo',
  N: 'cavalo',
};

/** O lance por extenso: "Nxd5+" vira "Cavalo captura em d5, com xeque". */
export function describeMove(san: string): string {
  const ending = san.endsWith('#') ? ', com mate' : san.endsWith('+') ? ', com xeque' : '';
  if (san.startsWith('O-O-O')) return `Roque grande${ending}`;
  if (san.startsWith('O-O')) return `Roque pequeno${ending}`;
  const [, letter = '', capture, square = '', promotion = ''] =
    san.match(/^([KQRBN]?)[a-h]?[1-8]?(x?)([a-h][1-8])(?:=([QRBN]))?/) ?? [];
  const piece = PIECES[letter] ?? 'peão';
  const name = piece.charAt(0).toUpperCase() + piece.slice(1);
  const became = promotion ? ` e vira ${PIECES[promotion]}` : '';
  return `${name} ${capture ? 'captura em' : 'para'} ${square}${became}${ending}`;
}

export const moveNumber = (fen: string): number => Number(fen.split(' ')[5] ?? 1);

/** "14. ♗d3" para brancas, "14… ♕xb2" para pretas. */
export function moveLabel(move: Pick<MoveReview, 'color' | 'san' | 'fenBefore'>): string {
  return `${moveNumber(move.fenBefore)}${move.color === 'w' ? '.' : '…'} ${figurine(move.san)}`;
}

/** `color` é um token CSS; use sempre junto do símbolo ou do texto. */
export const QUALITY: Record<
  MoveQuality,
  { symbol: string; label: string; plural: string; color: string }
> = {
  best: {
    symbol: '!',
    label: 'Melhor lance',
    plural: 'Melhores lances',
    color: 'var(--color-best)',
  },
  good: { symbol: '✓', label: 'Bom lance', plural: 'Bons lances', color: 'var(--color-good)' },
  inaccuracy: {
    symbol: '?!',
    label: 'Imprecisão',
    plural: 'Imprecisões',
    color: 'var(--color-inaccuracy)',
  },
  mistake: { symbol: '?', label: 'Erro', plural: 'Erros', color: 'var(--color-mistake)' },
  blunder: {
    symbol: '??',
    label: 'Erro grave',
    plural: 'Erros graves',
    color: 'var(--color-blunder)',
  },
};

import { t } from '@/i18n';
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

const pieceName = (letter: string): string =>
  ({
    K: t('rei', 'king'),
    Q: t('dama', 'queen'),
    R: t('torre', 'rook'),
    B: t('bispo', 'bishop'),
    N: t('cavalo', 'knight'),
  })[letter] ?? t('peão', 'pawn');

/** O lance por extenso: "Nxd5+" vira "Cavalo captura em d5, com xeque". */
export function describeMove(san: string): string {
  const ending = san.endsWith('#')
    ? t(', com mate', ', checkmate')
    : san.endsWith('+')
      ? t(', com xeque', ', check')
      : '';
  if (san.startsWith('O-O-O')) return t('Roque grande', 'Castles queenside') + ending;
  if (san.startsWith('O-O')) return t('Roque pequeno', 'Castles kingside') + ending;
  const [, letter = '', capture, square = '', promotion = ''] =
    san.match(/^([KQRBN]?)[a-h]?[1-8]?(x?)([a-h][1-8])(?:=([QRBN]))?/) ?? [];
  const piece = pieceName(letter);
  const name = piece.charAt(0).toUpperCase() + piece.slice(1);
  const action = capture ? t('captura em', 'takes on') : t('para', 'to');
  const became = promotion && t(' e vira ', ' and becomes a ') + pieceName(promotion);
  return `${name} ${action} ${square}${became}${ending}`;
}

export const moveNumber = (fen: string): number => Number(fen.split(' ')[5] ?? 1);

/** "14. ♗d3" para brancas, "14… ♕xb2" para pretas. */
export function moveLabel(move: Pick<MoveReview, 'color' | 'san' | 'fenBefore'>): string {
  return `${moveNumber(move.fenBefore)}${move.color === 'w' ? '.' : '…'} ${figurine(move.san)}`;
}

type QualityInfo = {
  /** Símbolo em texto corrido; vazio quando a notação não tem um. Na tela, prefira QualityMark. */
  symbol: string;
  /** Já no idioma atual: leia durante o render, em componente com useLang(). */
  readonly label: string;
  readonly plural: string;
  /** Token CSS: fundo do selo. Use sempre junto do símbolo ou do nome. */
  color: string;
  /** Lance comum: aparece discreto na lista e fora do gráfico. */
  quiet: boolean;
};

export const QUALITY: Record<MoveQuality, QualityInfo> = {
  brilliant: {
    symbol: '!!',
    get label() {
      return t('Brilhante', 'Brilliant');
    },
    get plural() {
      return t('Brilhantes', 'Brilliant');
    },
    color: 'var(--color-brilliant)',
    quiet: false,
  },
  great: {
    symbol: '!',
    get label() {
      return t('Ótimo lance', 'Great move');
    },
    get plural() {
      return t('Ótimos', 'Great');
    },
    color: 'var(--color-great)',
    quiet: false,
  },
  tricky: {
    symbol: '!?',
    get label() {
      return t('Cilada', 'Tricky');
    },
    get plural() {
      return t('Ciladas', 'Tricky');
    },
    color: 'var(--color-tricky)',
    quiet: false,
  },
  best: {
    symbol: '',
    get label() {
      return t('Melhor lance', 'Best move');
    },
    get plural() {
      return t('Melhores', 'Best');
    },
    color: 'var(--color-best)',
    quiet: true,
  },
  good: {
    symbol: '',
    get label() {
      return t('Bom lance', 'Good move');
    },
    get plural() {
      return t('Bons', 'Good');
    },
    color: 'var(--color-good)',
    quiet: true,
  },
  book: {
    symbol: '',
    get label() {
      return t('Teoria', 'Book move');
    },
    get plural() {
      return t('Teoria', 'Book');
    },
    color: 'var(--color-book)',
    quiet: true,
  },
  inaccuracy: {
    symbol: '?!',
    get label() {
      return t('Imprecisão', 'Inaccuracy');
    },
    get plural() {
      return t('Imprecisões', 'Inaccuracies');
    },
    color: 'var(--color-inaccuracy)',
    quiet: false,
  },
  mistake: {
    symbol: '?',
    get label() {
      return t('Erro', 'Mistake');
    },
    get plural() {
      return t('Erros', 'Mistakes');
    },
    color: 'var(--color-mistake)',
    quiet: false,
  },
  miss: {
    symbol: '×',
    get label() {
      return t('Chance perdida', 'Missed chance');
    },
    get plural() {
      return t('Chances perdidas', 'Missed chances');
    },
    color: 'var(--color-miss)',
    quiet: false,
  },
  blunder: {
    symbol: '??',
    get label() {
      return t('Erro grave', 'Blunder');
    },
    get plural() {
      return t('Erros graves', 'Blunders');
    },
    color: 'var(--color-blunder)',
    quiet: false,
  },
};

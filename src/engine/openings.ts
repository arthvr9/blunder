import type { MoveReview } from '@/types';

export type Opening = { eco: string; name: string };
/** Posições de teoria. O valor é a abertura, quando a posição tem nome próprio. */
export type Book = ReadonlyMap<string, Opening | null>;

/** Chave curta da posição, sem os contadores do FEN: transposições caem na mesma chave (FNV-1a). */
export function positionKey(fen: string): string {
  let hash = 0x811c9dc5;
  for (const char of fen.split(' ').slice(0, 4).join(' ')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Cada linha do arquivo é "chave" ou "chave ECO Nome". Gerado por scripts/build-openings.ts. */
export const parseBook = (lines: string[]): Book =>
  new Map(
    lines.map((line) => {
      const [key = '', eco, ...name] = line.split(' ');
      return [key, eco ? { eco, name: name.join(' ') } : null];
    }),
  );

export const EMPTY_BOOK: Book = new Map();
let loading: Promise<Book> | null = null;

/** Baixa o livro uma vez, só quando alguém precisa. Sem ele a análise continua, só não marca teoria. */
export function loadBook(): Promise<Book> {
  loading ??= import('./openings.json').then(
    ({ default: lines }) => parseBook(lines),
    () => {
      loading = null;
      return EMPTY_BOOK;
    },
  );
  return loading;
}

/** A abertura mais específica a que a partida chegou, pelas posições; null se nunca esteve no livro. */
export async function openingOf(moves: Pick<MoveReview, 'fenAfter'>[]): Promise<Opening | null> {
  const book = await loadBook();
  for (const { fenAfter } of [...moves].reverse()) {
    const opening = book.get(positionKey(fenAfter));
    if (opening) return opening;
  }
  return null;
}

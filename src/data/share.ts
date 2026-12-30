// Link de um lance, sem banco: a partida inteira vai compactada depois do "#".
import { Chess } from 'chess.js';

import { AppError, both } from '@/i18n';
import type { Game } from '@/types';

import { gameFromPgn } from './pgn';

// O link vem de fora. Uma partida de 300 lances não passa de 2 mil letras no link nem de 5 KB aberta.
const MAX_LINK = 16_000;
const MAX_PGN = 32_000;

const HEADERS = [
  'White',
  'Black',
  'WhiteElo',
  'BlackElo',
  'Result',
  'Date',
  'UTCDate',
  'EndDate',
  'SetUp',
  'FEN',
  'TimeControl',
  'Termination',
  'ECO',
  'ECOUrl',
  'Opening',
  'Link',
];

const broken = () =>
  new AppError(
    both(
      'O link veio incompleto ou com defeito. Peça para mandarem de novo.',
      'The link is incomplete or broken. Ask for it to be sent again.',
    ),
  );

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: GenericTransformStream, max: number) {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // Poucos bytes podem virar gigabytes: para no meio, sem esperar o fim.
    if (size > max) {
      await reader.cancel();
      throw broken();
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

const movesOf = (pgn: string): string => {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess.history().join(' ');
};

/** O que vai depois de "/ver#": o lance e a partida, só com o que a tela usa. */
export async function encodeShare(game: Game, ply: number): Promise<string> {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const found = { ...chess.getHeaders(), Result: game.result, BlunderId: game.id };
  const tags = [...HEADERS, 'BlunderId'].flatMap((name) => {
    const value = (found as Record<string, string | undefined>)[name];
    return value && !/^[?.*]+$/.test(value) ? [`[${name} "${value.replace(/["\\]/g, "'")}"]`] : [];
  });
  const pgn = `${tags.join('\n')}\n\n${chess.history().join(' ')} ${game.result}`;
  const bytes = await pipe(
    new TextEncoder().encode(pgn),
    new CompressionStream('deflate-raw'),
    Infinity,
  );
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${ply}.${data}`;
}

/** Lança AppError para link quebrado. `sameAs` é o id que a partida tem no navegador de quem mandou. */
export async function decodeShare(
  hash: string,
): Promise<{ game: Game; ply: number; sameAs: string | null }> {
  const [, ply, data = ''] = /^#?(\d{1,4})\.([\w-]+)$/.exec(hash.slice(0, MAX_LINK + 1)) ?? [];
  if (!ply || hash.length > MAX_LINK) throw broken();
  let pgn: string;
  try {
    const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    pgn = new TextDecoder().decode(
      await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_PGN),
    );
  } catch {
    throw broken();
  }
  return {
    game: gameFromPgn(pgn),
    ply: Number(ply),
    sameAs: /^\[BlunderId "([\w-]+)"\]$/m.exec(pgn)?.[1] ?? null,
  };
}

export const sameMoves = (a: Game, b: Game): boolean => movesOf(a.pgn) === movesOf(b.pgn);

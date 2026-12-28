import { Chess } from 'chess.js';

import { AppError, both, t, type Localized } from '../i18n';
import type { Game, TimeClass } from '../types';

type Headers = Record<string, string | undefined>;

const known = (value: string | undefined): string | null =>
  value && !/^[?\s-]*$/.test(value) ? value : null;

/** ".../openings/Kings-Indian-Defense-Normal-Variation...5.Nf3-O-O" → "King's Indian Defense Normal Variation" */
export function openingName(ecoUrl: string | null | undefined): string | null {
  const slug = ecoUrl?.split('/openings/')[1];
  if (!slug || slug === 'Undefined') return null;
  return slug
    .replace(/(\.\.\.|-\d+\.|-with-\d).*$/, '')
    .replaceAll('-', ' ')
    .replace(/\b(King|Queen|Bishop|Owen|Bird|Petrov|Philidor|Alekhine)s\b/g, "$1's")
    .replace(/\b(Caro) (Kann)\b|\b(Nimzo) (Indian)\b/g, (match) => match.replace(' ', '-'));
}

const TERMINATIONS: [RegExp, Localized][] = [
  [/ won by resignation$/, both(' venceu por desistência', ' won by resignation')],
  [/ won on time$/, both(' venceu no tempo', ' won on time')],
  [/ won by checkmate$/, both(' venceu por xeque-mate', ' won by checkmate')],
  [/ won - game abandoned$/, both(' venceu por abandono', ' won by abandonment')],
  [/^Game drawn by agreement$/, both('Empate por acordo', 'Draw by agreement')],
  [/^Game drawn by repetition$/, both('Empate por repetição', 'Draw by repetition')],
  [/^Game drawn by stalemate$/, both('Empate por afogamento', 'Draw by stalemate')],
  [/^Game drawn by insufficient material$/, both('Empate por material insuficiente', 'Draw by insufficient material')],
  [
    /^Game drawn by timeout vs insufficient material$/,
    both('Empate: tempo esgotado contra material insuficiente', 'Draw: timeout vs insufficient material'),
  ],
  [/^Game drawn by 50-move rule$/, both('Empate pela regra dos 50 lances', 'Draw by the 50-move rule')],
  [/^Game aborted$/, both('Partida cancelada', 'Game aborted')],
  [/^Time forfeit$/i, both('Tempo esgotado', 'Time forfeit')],
  [/^Abandoned$/i, both('Abandono', 'Abandoned')],
];

/** Traduz o header Termination; texto desconhecido passa como veio. */
export function translateTermination(text: string | undefined): Localized | null {
  const found = TERMINATIONS.find(([pattern]) => text && pattern.test(text));
  if (found && text) {
    return both(text.replace(found[0], found[1].pt), text.replace(found[0], found[1].en));
  }
  const raw = known(text);
  return raw ? both(raw, raw) : null;
}

export const resultOf = (text: string | undefined): Game['result'] =>
  text === '1-0' || text === '0-1' || text === '1/2-1/2' ? text : '*';

function timeClassOf(timeControl: string | null): TimeClass | null {
  if (timeControl?.startsWith('1/')) return 'daily';
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl ?? '');
  if (!match) return null;
  const seconds = Number(match[1]) + 40 * Number(match[2] ?? 0);
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : 'rapid';
}

/** Sem data no PGN, usa o momento da importação. */
function endTimeOf(h: Headers): number {
  const date = known(h.EndDate) ?? known(h.UTCDate) ?? known(h.Date) ?? '';
  const day = /^(\d{4})\.(\d\d|\?\?)\.(\d\d|\?\?)$/.exec(date);
  if (!day) return Date.now();
  const time = /^\d\d?:\d\d:\d\d/.exec(h.EndTime ?? h.UTCTime ?? '')?.[0].padStart(8, '0');
  const iso = `${day.slice(1).join('-').replaceAll('??', '01')}T${time ?? '12:00:00'}Z`;
  return Date.parse(iso) || Date.now();
}

// cyrb53: hash síncrono de 53 bits (crypto.subtle é assíncrono e gameFromPgn não pode ser).
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Importa um PGN colado. Lança AppError se inválido. */
export function gameFromPgn(input: string): Game {
  const pgn = input.trim();
  if (!pgn) throw new AppError(both('Cole o PGN de uma partida.', 'Paste the PGN of a game.'));
  if ((pgn.match(/^\[Event /gm)?.length ?? 0) > 1) {
    throw new AppError(both('Há mais de uma partida nesse PGN. Cole uma de cada vez.', 'There is more than one game in this PGN. Paste one at a time.'));
  }

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    throw new AppError(both('PGN inválido. Confira se o texto foi copiado por inteiro e se os lances são legais.', 'Invalid PGN. Check that you copied all of it and that the moves are legal.'));
  }
  const moves = chess.history();
  if (moves.length === 0) throw new AppError(both('Esse PGN não tem nenhum lance.', 'This PGN has no moves.'));
  if (moves.includes('--')) throw new AppError(both('Esse PGN tem lances nulos e não pode ser analisado.', 'This PGN has null moves and cannot be analyzed.'));

  const h: Headers = chess.getHeaders();
  const variant = known(h.Variant);
  if (variant && !/^(standard|chess|from position)$/i.test(variant)) {
    throw new AppError(both(`Só partidas de xadrez padrão podem ser analisadas (esta é ${variant}).`, `Only standard chess games can be analyzed (this one is ${variant}).`));
  }

  const onBoard = chess.isCheckmate()
    ? chess.turn() === 'w' ? '0-1' : '1-0'
    : chess.isStalemate() ? '1/2-1/2' : '*';
  const result = resultOf(h.Result);
  const link = [h.Link, h.Site].find((value) => value && /^https:\/\//.test(value));
  const timeControl = known(h.TimeControl);
  const rating = (elo: string | undefined) => Number.parseInt(elo ?? '', 10) || null;

  return {
    id: `pgn-${hash(pgn.replace(/\s+/g, ' '))}`,
    url: link ?? null,
    pgn,
    white: { username: known(h.White) ?? t('Brancas', 'White'), rating: rating(h.WhiteElo) },
    black: { username: known(h.Black) ?? t('Pretas', 'Black'), rating: rating(h.BlackElo) },
    result: result === '*' ? onBoard : result,
    termination: translateTermination(h.Termination),
    timeClass: timeClassOf(timeControl),
    timeControl,
    endTime: endTimeOf(h),
    opening: openingName(h.ECOUrl) ?? known(h.Opening),
    eco: known(h.ECO),
  };
}

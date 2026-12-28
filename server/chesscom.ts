import dns from 'node:dns';

import { z } from 'zod';

import { openingName, resultOf, translateTermination } from '../src/data/pgn';
import { both, type Localized } from '../src/i18n';
import type { Game } from '../src/types';

// Numa rede com IPv6 quebrado, tentar IPv6 primeiro trava a chamada.
dns.setDefaultResultOrder('ipv4first');

const API = 'https://api.chess.com/pub/player';
const TIMEOUT_MS = 15_000;
// O chess.com pede um contato (e-mail ou usuário de lá) para avisar antes de bloquear.
const CONTACT = process.env.CHESSCOM_CONTACT;
const USER_AGENT = `chess-reviewer/0.1${CONTACT ? ` (contact: ${CONTACT})` : ''}`;
const MINUTE = 60_000;
const MAX_CACHED = 20; // um mês cheio passa de 3 MB
const MAX_WAITING = 20;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly text: Localized,
  ) {
    super(text.pt);
  }
}

async function download(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return await response.json();
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new HttpError(504, both('O chess.com demorou demais para responder. Tente de novo.', 'Chess.com took too long to answer. Try again.'));
    }
    throw new HttpError(502, both('Não foi possível falar com o chess.com. Confira sua internet.', 'Could not reach chess.com. Check your connection.'));
  }
  if (response.status === 404 || response.status === 410) {
    throw new HttpError(404, both('Jogador não encontrado no chess.com.', 'Player not found on chess.com.'));
  }
  if (response.status === 429) {
    throw new HttpError(429, both('O chess.com pediu para ir mais devagar. Espere um minuto e tente de novo.', 'Chess.com asked us to slow down. Wait a minute and try again.'));
  }
  throw new HttpError(502, both(`O chess.com respondeu com erro (${response.status}). Tente mais tarde.`, `Chess.com returned an error (${response.status}). Try again later.`));
}

const cache = new Map<string, { value: unknown; expires: number }>();
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

/** Cache em memória + fila: o chess.com limita chamadas paralelas, então vai uma por vez. */
async function load<T>(url: string, ttl: number, parse: (body: unknown) => T): Promise<T> {
  const cached = () => {
    const hit = cache.get(url);
    return hit && hit.expires > Date.now() ? (hit.value as T) : undefined;
  };
  const run = async () => {
    const hit = cached(); // outra chamada igual pode ter terminado enquanto esta esperava
    if (hit) return hit;
    const value = parse(await download(url));
    cache.delete(url);
    cache.set(url, { value, expires: Date.now() + ttl });
    const oldest = cache.keys().next();
    if (cache.size > MAX_CACHED && !oldest.done) cache.delete(oldest.value);
    return value;
  };
  const hit = cached();
  if (hit) return hit;
  if (waiting >= MAX_WAITING) {
    throw new HttpError(503, both('Tem muita gente buscando partidas agora. Tente de novo em instantes.', 'Lots of people are looking up games right now. Try again in a moment.'));
  }
  waiting++;
  const result = queue.then(run).finally(() => waiting--);
  queue = result.catch(() => undefined);
  return result;
}

function parseOr502<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(502, both('O chess.com respondeu num formato inesperado.', 'Chess.com answered in an unexpected format.'));
  return parsed.data;
}

const archivesSchema = z.object({ archives: z.array(z.string()) });

export function getMonths(username: string): Promise<string[]> {
  return load(`${API}/${username}/games/archives`, MINUTE, (body) =>
    parseOr502(archivesSchema, body)
      .archives.flatMap((url) => {
        const match = /\/(\d{4})\/(\d{2})$/.exec(url);
        return match ? [`${match[1]}-${match[2]}`] : [];
      })
      .sort()
      .reverse(),
  );
}

const playerSchema = z.object({
  username: z.string().min(1),
  rating: z.number().nullable().catch(null),
});
const gameSchema = z.object({
  url: z.url({ protocol: /^https$/ }),
  pgn: z.string(),
  rules: z.literal('chess'),
  end_time: z.number(),
  time_class: z.enum(['bullet', 'blitz', 'rapid', 'daily']).nullable().catch(null),
  time_control: z.string().nullable().catch(null),
  eco: z.string().nullable().catch(null),
  white: playerSchema,
  black: playerSchema,
});

/** Converte uma partida do chess.com; null se for variante, malformada ou sem lances. */
export function toGame(raw: unknown): Game | null {
  const parsed = gameSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { url, pgn, end_time, time_class, time_control, eco, white, black } = parsed.data;
  const headers = new Map(
    Array.from(pgn.matchAll(/^\[(\w+) "(.*)"\]/gm), (match) => [match[1], match[2]]),
  );
  if (!/^\d+\./.test(pgn.replace(/^\[.*\]\s*$/gm, '').trim())) return null;
  return {
    // "/game/live/123" → "live-123": ids de live e daily podem colidir.
    id: new URL(url).pathname.replace(/^\/game\//, '').replace(/[^\w-]+/g, '-'),
    url,
    pgn,
    white,
    black,
    result: resultOf(headers.get('Result')),
    termination: translateTermination(headers.get('Termination')),
    timeClass: time_class,
    timeControl: time_control,
    endTime: end_time * 1000,
    opening: openingName(eco ?? headers.get('ECOUrl')),
    eco: headers.get('ECO') ?? null,
  };
}

const monthSchema = z.object({ games: z.array(z.unknown()) });

export function getGames(
  username: string,
  month: string,
): Promise<{ games: Game[]; skipped: number }> {
  const past = month < new Date().toISOString().slice(0, 7);
  const url = `${API}/${username}/games/${month.replace('-', '/')}`;
  return load(url, past ? 360 * MINUTE : MINUTE, (body) => {
    const raw = parseOr502(monthSchema, body).games;
    const games = raw.map(toGame).filter((game) => game !== null);
    games.sort((a, b) => b.endTime - a.endTime);
    return { games, skipped: raw.length - games.length };
  });
}

// @vitest-environment node
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { createApp } from './app';
import { toGame } from './chesscom';

const raw = {
  url: 'https://www.chess.com/game/live/692667823',
  pgn: `[White "Hikaru"]
[Black "Godswill"]
[Result "1-0"]
[ECO "C25"]
[Termination "Hikaru won by resignation"]

1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 1-0
`,
  time_control: '180',
  end_time: 1389052479,
  time_class: 'blitz',
  rules: 'chess',
  white: { username: 'Hikaru', rating: 2354, result: 'win' },
  black: { username: 'Godswill', rating: 2167, result: 'resigned' },
  eco: 'https://www.chess.com/openings/Kings-Indian-Defense-Normal-Variation...5.Nf3-O-O-6.h3-c6',
};

const realFetch = globalThis.fetch;
const upstream = vi.fn<(url: string) => Promise<Response>>();
let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp('/nao/existe').listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.stubGlobal('fetch', upstream);
});
afterEach(() => {
  vi.unstubAllGlobals();
  upstream.mockReset();
});

async function call(path: string) {
  const response = await realFetch(base + path);
  return { status: response.status, body: await response.json() };
}

test('mapeia a partida do chess.com', () => {
  expect(toGame(raw)).toEqual({
    id: 'live-692667823',
    url: raw.url,
    pgn: raw.pgn,
    white: { username: 'Hikaru', rating: 2354 },
    black: { username: 'Godswill', rating: 2167 },
    result: '1-0',
    termination: { pt: 'Hikaru venceu por desistência', en: 'Hikaru won by resignation' },
    timeClass: 'blitz',
    timeControl: '180',
    endTime: 1389052479000,
    opening: "King's Indian Defense Normal Variation",
    eco: 'C25',
  });
  expect(toGame({ ...raw, url: raw.url.replace('live', 'daily') })?.id).toBe('daily-692667823');
});

test('variante, malformada, sem pgn e sem lances são puladas sem derrubar o mês', async () => {
  const { eco: _eco, time_class: _tc, ...partial } = raw;
  const games = [
    raw,
    { ...raw, rules: 'chess960' },
    { ...raw, pgn: undefined },
    { ...raw, pgn: '[Result "0-1"]\n\n0-1' },
    { ...raw, white: null },
    'lixo',
    { ...partial, end_time: raw.end_time + 1 },
  ];
  upstream.mockResolvedValue(Response.json({ games }));
  const { status, body } = await call('/api/players/Mapeia/games/2014-01');
  expect(status).toBe(200);
  expect(body.skipped).toBe(5);
  expect(body.games).toHaveLength(2);
  expect(body.games[0]).toMatchObject({ opening: null, timeClass: null }); // mais recente primeiro
  expect(upstream).toHaveBeenCalledWith(
    'https://api.chess.com/pub/player/mapeia/games/2014/01',
    expect.anything(),
  );
});

test('lista meses do mais recente ao mais antigo, uma chamada externa só', async () => {
  const at = (month: string) => `https://api.chess.com/pub/player/meses/games/${month}`;
  upstream.mockResolvedValue(Response.json({ archives: [at('2025/12'), at('2026/01')] }));
  const [first, second] = await Promise.all([
    call('/api/players/meses/months'),
    call('/api/players/MESES/months'),
  ]);
  expect(first.body).toEqual({ months: ['2026-01', '2025-12'] });
  expect(second.body).toEqual(first.body);
  expect(upstream).toHaveBeenCalledTimes(1);
});

test.each([
  '/api/players/..%2F..%2Fadmin/months',
  '/api/players/a%40evil.com/months',
  '/api/players/a%0a/months',
  '/api/players/%ZZ/months',
  `/api/players/${'a'.repeat(51)}/months`,
  '/api/players/hikaru/games/2014-13',
  '/api/players/hikaru/games/2014%2F01',
  '/api/players/hikaru/games/2014-01%3Fx=1',
])('recusa %s sem chamar o chess.com', async (path) => {
  const { status, body } = await call(path);
  expect(status).toBe(400);
  expect(body.error).toEqual({ pt: expect.any(String), en: expect.any(String) });
  expect(upstream).not.toHaveBeenCalled();
});

test.each<[string, number, () => Promise<Response>]>([
  ['e404', 404, async () => Response.json({ code: 0 }, { status: 404 })],
  ['e429', 429, async () => new Response('', { status: 429 })],
  ['e500', 502, async () => new Response('', { status: 500 })],
  ['ehtml', 502, async () => new Response('<html>')],
  ['eformato', 502, async () => Response.json({ outra: 'coisa' })],
  ['erede', 502, async () => { throw new TypeError('fetch failed'); }],
  ['etempo', 504, async () => { throw new DOMException('timeout', 'TimeoutError'); }],
])('falha externa %s vira %i e não fica em cache', async (user, status, respond) => {
  upstream.mockImplementationOnce(respond);
  const failed = await call(`/api/players/${user}/months`);
  expect(failed.status).toBe(status);
  expect(Object.keys(failed.body)).toEqual(['error']);
  upstream.mockResolvedValueOnce(Response.json({ archives: [] }));
  expect((await call(`/api/players/${user}/months`)).status).toBe(200);
});

test('rota desconhecida da API é 404 JSON e front ausente é avisado', async () => {
  expect(await call('/api/nada')).toEqual({ status: 404, body: { error: { pt: 'Rota não encontrada.', en: 'Route not found.' } } });
  const page = await realFetch(`${base}/partida/live-1`);
  expect(page.status).toBe(503);
  expect(await page.text()).toContain('npm run build');
});

test('limita buscas por visitante, e não todo mundo junto', async () => {
  const from = (ip: string) =>
    realFetch(`${base}/api/players/${encodeURIComponent('nome inválido')}/months`, {
      headers: { 'X-Forwarded-For': ip },
    });
  for (let i = 0; i < 60; i++) expect((await from('203.0.113.7')).status).toBe(400);
  const blocked = await from('203.0.113.7');
  expect(blocked.status).toBe(429);
  expect(await blocked.json()).toEqual({ error: { pt: expect.stringContaining('Espere um minuto'), en: expect.stringContaining('Wait a minute') } });
  expect((await from('203.0.113.8')).status).toBe(400);
});

test('recusa buscas novas quando a fila do chess.com está cheia', async () => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  upstream.mockImplementation(async () => {
    await gate;
    return Response.json({ archives: [] });
  });
  const statusOf = async (n: number) =>
    (
      await realFetch(`${base}/api/players/fila${n}/months`, {
        headers: { 'X-Forwarded-For': '203.0.113.9' },
      })
    ).status;
  const queued = Array.from({ length: 20 }, (_, n) => statusOf(n));
  await vi.waitFor(async () => expect(await statusOf(99)).toBe(503));
  release();
  expect(new Set(await Promise.all(queued))).toEqual(new Set([200]));
  expect(await statusOf(100)).toBe(200);
});

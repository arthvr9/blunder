import { expect, it } from 'vitest';

import { gameFromPgn } from './pgn';
import { decodeShare, encodeShare, sameMoves } from './share';

const game = gameFromPgn(
  `[Event "Live Chess"]
[White "Zé \\"Torre\\" 🐱"]
[Black "bia"]
[WhiteElo "812"]
[Result "1-0"]
[UTCDate "2026.12.28"]
[TimeControl "600"]
[Link "https://www.chess.com/game/live/1"]

1. e4 {[%clk 0:09:58]} e5 (1... c5 2. Nf3) 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`.replaceAll(
    '\\"',
    "'",
  ),
);

const pack = async (text: string) => {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return Buffer.from(await new Response(stream).arrayBuffer()).toString('base64url');
};

it('leva a partida e o lance no link, sem relógio nem variantes', async () => {
  const link = await encodeShare(game, 7);
  expect(link).toMatch(/^7\.[\w-]+$/);
  const shared = await decodeShare(`#${link}`);
  expect(shared).toMatchObject({ ply: 7, sameAs: game.id });
  expect(shared.game).toMatchObject({
    white: game.white,
    black: game.black,
    result: '1-0',
    url: game.url,
    timeControl: '600',
  });
  expect(sameMoves(shared.game, game)).toBe(true);
  expect(shared.game.pgn).not.toContain('clk');
  // O mesmo link dá sempre o mesmo id: abrir duas vezes não duplica a partida.
  expect((await decodeShare(link)).game.id).toBe(shared.game.id);
});

it('leva partida que começa de outra posição', async () => {
  const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 40';
  const ending = gameFromPgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n40... Kd7 41. e4 *`);
  const { game: opened } = await decodeShare(await encodeShare(ending, 1));
  expect(opened.pgn).toContain(fen);
  expect(sameMoves(opened, ending)).toBe(true);
});

it('recusa link quebrado, lixo e lance ilegal', async () => {
  const link = await encodeShare(game, 7);
  const bad = [
    '',
    '#',
    '#7.',
    'x',
    '7.%%%',
    '7.AAAA',
    link.slice(0, 40),
    `7.${'A'.repeat(20_000)}`,
  ];
  for (const hash of bad)
    await expect(decodeShare(hash), hash.slice(0, 20)).rejects.toHaveProperty('text');
  await expect(decodeShare(`1.${await pack('1. e4 e5 2. Ke4')}`)).rejects.toHaveProperty('text');
});

it('para de abrir no meio uma bomba de descompressão', async () => {
  const bomb = await pack('a'.repeat(12_000_000));
  expect(bomb.length).toBeLessThan(16_000);
  await expect(decodeShare(`1.${bomb}`)).rejects.toHaveProperty('text');
});

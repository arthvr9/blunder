import { afterEach, expect, test, vi } from 'vitest';

import { both } from '@/i18n';
import type { Game, GameReview, MoveQuality, MoveReview } from '@/types';

import { deriveExercises } from './exercises';
import { fetchMonths, gameFromPgn } from './index';
import { openingName } from './pgn';

afterEach(() => vi.unstubAllGlobals());

const FULL = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.05.02"]
[White "Ana"]
[Black "Bia"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "?"]
[ECO "C50"]
[ECOUrl "https://www.chess.com/openings/Italian-Game-3...Nf6"]
[TimeControl "180+2"]
[EndDate "2024.05.02"]
[EndTime "8:28:50 GMT+0000"]
[Termination "Ana won by checkmate"]
[Link "https://www.chess.com/game/live/1"]

1. e4 {[%clk 0:03:00]} e5 $1 (1... c5 2. Nf3 (2. c3 d5) d6) 2. Bc4 Nc6 {bom lance} 3. Qh5 Nf6?? 4. Qxf7# 1-0`;

test('gameFromPgn lê headers, relógio, comentários e variações', () => {
  expect(gameFromPgn(FULL)).toMatchObject({
    url: 'https://www.chess.com/game/live/1',
    white: { username: 'Ana', rating: 1500 },
    black: { username: 'Bia', rating: null },
    result: '1-0',
    termination: { pt: 'Ana venceu por xeque-mate', en: 'Ana won by checkmate' },
    timeClass: 'blitz',
    timeControl: '180+2',
    endTime: Date.UTC(2024, 4, 2, 8, 28, 50),
    opening: 'Italian Game',
    eco: 'C50',
  });
});

test('gameFromPgn tem id determinístico e seguro para URL', () => {
  const { id } = gameFromPgn(FULL);
  expect(id).toMatch(/^pgn-[a-z0-9]+$/);
  expect(gameFromPgn(`\n${FULL.replaceAll('\n', '\r\n')}\n\n`).id).toBe(id);
  expect(gameFromPgn('1. e4 e5').id).not.toBe(gameFromPgn('1. e4 e6').id);
});

test('gameFromPgn aceita só lances e FEN inicial', () => {
  expect(gameFromPgn('1. f3 e5 2. g4 Qh4#')).toMatchObject({
    white: { username: 'Brancas', rating: null },
    black: { username: 'Pretas', rating: null },
    result: '0-1',
    url: null,
    timeClass: null,
    opening: null,
  });
  const fen = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *';
  expect(gameFromPgn(fen).result).toBe('*');
});

test.each([
  ['', /Cole o PGN/],
  ['   \n', /Cole o PGN/],
  ['isto não é xadrez', /inválido/],
  ['1. e4 e5 2. Ke3', /inválido/],
  ['[White "Ana"]\n\n*', /nenhum lance/],
  ['[Variant "Atomic"]\n\n1. e4 e5 *', /Atomic/],
  [`${FULL}\n\n${FULL}`, /uma de cada vez/],
])('gameFromPgn rejeita %j', (pgn, message) => {
  expect(() => gameFromPgn(pgn)).toThrow(message);
});

test('openingName corta os lances e devolve apóstrofos e hífens', () => {
  const name = (slug: string) => openingName(`https://www.chess.com/openings/${slug}`);
  expect(name('Queens-Gambit-Declined-Charousek-Variation...9.Bh4-Nbd7')).toBe(
    "Queen's Gambit Declined Charousek Variation",
  );
  expect(name('Caro-Kann-Defense-2.Nf3-d5-3.d3')).toBe('Caro-Kann Defense');
  expect(name('Modern-Defense-with-1-e4')).toBe('Modern Defense');
  expect(name('Undefined')).toBeNull();
});

test('ApiError traz a mensagem do servidor ou avisa que ele está fora do ar', async () => {
  const respond = (response: Response) => vi.stubGlobal('fetch', async () => response);
  respond(Response.json({ error: both('Jogador não encontrado no chess.com.', 'Player not found on chess.com.') }, { status: 404 }));
  await expect(fetchMonths('x')).rejects.toMatchObject({ status: 404, message: /não encontrado/ });
  respond(new Response('', { status: 500 }));
  await expect(fetchMonths('x')).rejects.toThrow(/servidor não respondeu/);
  await expect(fetchMonths('../x')).rejects.toMatchObject({ status: 400 });
});

const move = (ply: number, quality: MoveQuality): MoveReview => ({
  ply,
  color: ply % 2 ? 'w' : 'b',
  san: 'e4',
  uci: 'e2e4',
  fenBefore: '',
  fenAfter: '',
  scoreBefore: { type: 'cp', value: 0 },
  scoreAfter: { type: 'cp', value: 0 },
  winBefore: 50,
  winAfter: 50,
  accuracy: 100,
  quality,
  alternatives: [],
  comment: both('', ''),
  tip: null, motif: null,
  clockSeconds: null,
});

function reviewed(id: string, white: string, black: string, endTime: number, moves: MoveReview[]) {
  const game: Game = {
    ...gameFromPgn('1. e4 e5'),
    id,
    endTime,
    white: { username: white, rating: null },
    black: { username: black, rating: null },
  };
  const zero = {
    brilliant: 0, great: 0, tricky: 0, best: 0, good: 0,
    book: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0,
  };
  const review: GameReview = {
    version: 2,
    gameId: id,
    depth: 1,
    analyzedAt: 0,
    initialFen: '',
    initialScore: { type: 'cp', value: 0 },
    moves,
    accuracy: { w: 0, b: 0 },
    rating: { w: null, b: null },
    counts: { w: zero, b: zero },
    spans: [],
    turningPoints: [],
    summary: both('', ''),
    tips: { w: [], b: [] },
  };
  return { game, review };
}

test('deriveExercises: só erros do usuário, pendentes primeiro e partida recente antes', () => {
  const list = deriveExercises(
    ' HIKARU ',
    [
      reviewed('old', 'Hikaru', 'Ana', 1, [
        move(1, 'blunder'),
        move(2, 'blunder'),
        move(3, 'inaccuracy'),
        { ...move(5, 'blunder'), winBefore: 2 }, // já estava perdida
      ]),
      reviewed('new', 'Bia', 'hikaru', 2, [move(2, 'mistake'), move(3, 'blunder'), move(4, 'blunder')]),
      reviewed('other', 'Ana', 'Bia', 3, [move(1, 'blunder')]),
    ],
    new Map([['new:2', { attempts: 3, solvedAt: 99 }]]),
  );
  expect(list.map(({ exercise }) => exercise.id)).toEqual(['new:4', 'old:1', 'new:2']);
  expect(list[0]).toMatchObject({
    exercise: { gameId: 'new', opponent: 'Bia', endTime: 2 },
    progress: { attempts: 0, solvedAt: null },
  });
});

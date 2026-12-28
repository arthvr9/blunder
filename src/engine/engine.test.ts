import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';

import { both } from '@/i18n';
import type { Game } from '@/types';

import { buildReview, parseGame, terminalEval } from './analysis';
import { pickHumanMove } from './coach';
import { exchange } from './board';
import { advantageSpans, classify, winPercent } from './score';
import { cp, evalOf, judge, line, mate } from './test-helpers';
import { phrase, picker } from './text';
import { Iterations, parseInfo } from './uci';

const gameOf = (pgn: string, extra: Partial<Game> = {}): Game => ({
  id: 'g1',
  url: null,
  pgn,
  white: { username: 'a', rating: null },
  black: { username: 'b', rating: null },
  result: '1-0',
  termination: null,
  timeClass: null,
  timeControl: null,
  endTime: 0,
  opening: null,
  eco: null,
  ...extra,
});

describe('UCI e score', () => {
  it('converte o score de quem joga para o ponto de vista das brancas', () => {
    const text = 'info depth 14 seldepth 20 multipv 2 score cp 35 nodes 1 nps 1 time 1 pv e7e5 g1f3';
    expect(parseInfo(text, 'b')).toEqual({ depth: 14, multiPv: 2, nodes: 1, line: line(cp(-35), 'e7e5 g1f3') });
    expect(parseInfo('info depth 9 score mate -3 pv e8d8', 'b')?.line.score).toEqual(mate(3, 'w'));
    expect(parseInfo('info depth 9 score mate 2 pv d1h5', 'w')?.line.score).toEqual(mate(2, 'w'));
    expect(parseInfo('info depth 9 score cp 900 lowerbound nodes 1 pv d1h5', 'w')).toBeNull();
    expect(parseInfo('info depth 5 currmove e2e4 currmovenumber 1', 'w')).toBeNull();
  });

  it('descarta a iteração que o teto de nós interrompeu', () => {
    const iterations = new Iterations(1000);
    const feed = (depth: number, multiPv: number, nodes: number, score: number) =>
      iterations.add({ depth, multiPv, nodes, line: line(cp(score), 'e2e4') });
    feed(9, 1, 500, 30);
    feed(9, 2, 500, 10);
    feed(10, 1, 900, 40); // bloco misto: a segunda linha ainda é da profundidade anterior
    feed(9, 2, 900, 10);
    feed(11, 1, 1003, 99); // emitido depois do corte
    feed(11, 2, 1003, 10);
    iterations.close();
    expect(iterations.complete?.depth).toBe(9);
    expect(iterations.complete?.lines.map(({ score }) => score)).toEqual([cp(30), cp(10)]);
  });

  it('classifica pela perda de chance de vitória', () => {
    expect(classify(35, false)).toBe('blunder');
    expect(classify(20, false)).toBe('mistake');
    expect(classify(10, false)).toBe('inaccuracy');
    expect(classify(9, false)).toBe('good');
    expect(classify(40, true)).toBe('best');
    // Trocar mate forçado por posição totalmente ganha não é erro grave.
    expect(classify(100 - winPercent(cp(900), 'w'), false)).toBe('good');
  });

  it('reconhece posições terminais sem engine', () => {
    expect(terminalEval(new Chess('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1'), 14)?.score).toEqual(mate(0, 'w'));
    expect(terminalEval(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 14)).toMatchObject({ score: cp(0), lines: [] });
    expect(terminalEval(new Chess('7k/8/6K1/8/8/8/8/8 b - - 0 1'), 14)?.score).toEqual(cp(0));
    expect(terminalEval(new Chess(), 14)).toBeNull();
  });
});

describe('spans', () => {
  it('não pisca com oscilações curtas e cobre todos os lances', () => {
    expect(advantageSpans([50, 52, 80, 78, 82, 20, 79, 81, 58, 80, 30, 25, 20])).toEqual([
      { from: 1, to: 2, side: 'equal' },
      { from: 3, to: 10, side: 'w' },
      { from: 11, to: 13, side: 'b' },
    ]);
  });
});

describe('comentários', () => {
  it('aponta a peça pendurada com a captura real', () => {
    // 2. Qg4 deixa a dama na diagonal do bispo de c8.
    const fen = 'rnbqkbnr/ppp1pppp/3p4/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const review = judge(fen, 'd1g4', [line(cp(50), 'd2d4 g8f6 b1c3 g7g6')], [line(cp(-900), 'c8g4 b1c3 g8f6 f2f3 g4d7')]);
    expect(review.quality).toBe('blunder');
    expect(review.comment.pt).toContain('Coloca a dama em g4 sem defesa: Bxg4 captura de graça');
    expect(review.comment.pt).toContain('Melhor era d4');
    expect(review.tip?.pt).not.toContain('d4');
  });

  it('não chama de pendurada a peça que só foi trocada', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
    const review = judge(
      fen,
      'b5c6',
      [line(cp(40), 'e1g1 g8f6 d2d3'), line(cp(5), 'b5c6 d7c6 d2d3')],
      [line(cp(0), 'd7c6 d2d3 g8f6 b1c3')],
    );
    expect(review.quality).toBe('good');
    expect(review.comment.pt).toContain('Troca peças de mesmo valor');
  });

  it('aponta mate perdido e mate permitido', () => {
    const missed = judge(
      '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
      'a1b1',
      [line(mate(1, 'w'), 'a1a8')],
      [line(cp(450), 'g8f8 b1b7 f8e8')],
    );
    expect(missed.comment.pt).toContain('Deixou passar xeque-mate em um lance: Ra8#');
    expect(missed.tip?.pt).toContain('xeques');

    const allowed = judge(
      'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
      'g2g4',
      [line(cp(-80), 'e2e4 g8f6 b1c3')],
      [line(mate(1, 'b'), 'd8h4')],
    );
    expect(allowed.quality).toBe('blunder');
    expect(allowed.comment.pt).toContain('Permite xeque-mate já na resposta: Qh4#');
  });

  it('trata afogamento com posição ganha como erro grave', () => {
    const review = judge('7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', 'f2f7', [line(mate(1, 'w'), 'f2f8')], []);
    expect(review).toMatchObject({ quality: 'blunder', winAfter: 50, scoreAfter: cp(0) });
    expect(review.comment.pt).toContain('Afogamento');
  });

  it.each([
    {
      name: 'atribui a perda à peça certa quando a linha começa com uma troca',
      fen: 'rnbqk1nr/ppp1b1pp/5p2/4N3/4P3/8/PPP2PPP/RNBQKB1R w KQkq - 0 6',
      uci: 'e5g4',
      before: line(cp(502), 'd1h5 g7g6 e5g6 h7g6 f1b5 c7c6 h5h8 c8e6 b5e2 b8d7 e1g1 d7e5'),
      after: line(cp(-466), 'd8d1 e1d1 c8g4 d1e1 b8c6 c1f4 e8c8 b1c3 d8d7 f1e2 g4e6 c3b5'),
      comment: 'Perde o cavalo em g4: Qxd1+ Kxd1 Bxg4+. Melhor era Qh5+.',
    },
    {
      name: 'mostra a sequência quando a captura só funciona por causa dela',
      fen: 'r1bqkbnr/pppp3p/5p2/n3p1p1/2BPP3/1P3N2/P1P2PPP/RNBQK2R w KQkq - 0 6',
      uci: 'e1g1',
      before: line(cp(649), 'f3g5 e8e7 g5f7 d8e8 f7h8 a5c4 b3c4 f8g7 e1g1 d7d6 d4e5 f6e5'),
      after: line(cp(96), 'a5c4 b3c4 d7d6 b1c3 c7c6 a1b1 g8e7 f3g5 f6g5 c1g5 e5d4 d1h5'),
      comment: 'Deixou passar Nxg5, que ganha material: Nxg5 Ke7 Nf7 Qe8 Nxh8 Nxc4 bxc4.',
    },
    {
      name: 'conta o ataque ao rei que o melhor lance iniciava',
      fen: 'rnbqkb1r/ppp3pp/4pp1n/8/3Pp1N1/8/PPP2PPP/RNBQKB1R w KQkq - 2 6',
      uci: 'g4e3',
      before: line(cp(250), 'g4h6 g7h6 d1h5 e8e7 c1e3 d8e8 h5h4 b8d7 b1c3 e7d8 e1c1 f8e7'),
      after: line(cp(-148), 'f6f5 b1c3 f8e7 d4d5 h6f7 d5e6 d8d1 e1d1 c8e6 e3d5 e7d6 d5f4'),
      comment:
        'Deixou passar um ataque ao rei: Nxh6 gxh6 Qh5+ Ke7. O rei adversário sai do lugar e não pode mais rocar.',
    },
    {
      name: 'cita o ataque duplo que vem junto com a captura',
      fen: 'rnb1k1nr/pppp1ppp/8/4N3/1b2P2q/8/PPPP1PPP/RNBQKB1R w KQkq - 1 4',
      uci: 'g2g3',
      before: line(cp(256), 'd1e2 g8f6 a2a3 b4d6 e5c4 h4e4 c4d6 c7d6 e2e4 f6e4 b1c3 e4f6'),
      after: line(cp(-384), 'h4e4 d1e2 e4h1 e5g6 b4e7 g6h8 d7d6 b1c3 g8f6 c3b5 h1c6 d2d4'),
      comment:
        'Permite Qxe4+, que captura o peão em e4 e ataca ao mesmo tempo o cavalo em e5, o rei em e1 e a torre em h1. Melhor era Qe2.',
    },
  ])('$name', ({ fen, uci, before, after, comment }) => {
    expect(judge(fen, uci, [before], [after]).comment.pt).toBe(comment);
  });

  it('explica o lance bom pelo que ele resolve', () => {
    // 3... g6 tira a dama branca de cima de f7.
    const scholar = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
    const g6 = judge(scholar, 'g7g6', [line(cp(-40), 'g7g6 h5f3 g8f6')], [line(cp(-40), 'h5f3 g8f6 g1e2')]);
    expect(g6.comment.pt).toBe('Impede a ameaça de xeque-mate com Qxf7#.');

    const defended = judge(
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
      'b8c6',
      [line(cp(30), 'b8c6 f1b5 a7a6')],
      [line(cp(30), 'f1b5 a7a6 b5a4')],
    );
    expect(defended.comment.pt).toBe('Defende o peão em e5, na mira e até então sem defesa.');

    const quiet = judge(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      'a2a3',
      [line(cp(20), 'a2a3 e7e5 c2c4')],
      [line(cp(20), 'e7e5 c2c4 g8f6')],
    );
    expect(quiet.comment.pt).toBe('É o lance recomendado aqui.');
  });

  it('lance único nunca é erro', () => {
    const review = judge('k7/8/1K6/8/8/8/8/7R b - - 0 1', 'a8b8', [line(cp(500), 'a8b8 h1h8')], [line(mate(1, 'w'), 'h1h8')]);
    expect(review).toMatchObject({ quality: 'best', tip: null, comment: { pt: 'Era o único lance legal.' } });
  });
});

describe('partida', () => {
  it('monta a análise de uma partida que começa com as pretas e tem relógio', async () => {
    const pgn = `[SetUp "1"]
[FEN "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2"]

2... d6 {[%clk 0:02:59.9]} 3. a3 {[%clk 1:00:05]} 3... Qh4# {[%clk 0:02:50]} 0-1`;
    const parsed = parseGame(pgn);
    expect(parsed.positions).toHaveLength(4);
    const [start = '', afterD6 = '', afterA3 = '', final = ''] = parsed.positions;
    const end = terminalEval(new Chess(final), 14);
    if (!end) throw new Error('a posição final deveria ser terminal');
    const evals = [
      evalOf(start, line(mate(1, 'b'), 'd8h4')),
      evalOf(afterD6, line(cp(-150), 'd2d3 g8f6 b1c3')),
      evalOf(afterA3, line(mate(1, 'b'), 'd8h4')),
      end,
    ];
    const review = await buildReview(gameOf(pgn, { result: '0-1' }), parsed, evals, 14);
    expect(review.initialFen).toBe(start);
    expect(review.moves.map((move) => [move.ply, move.color, move.clockSeconds])).toEqual([
      [1, 'b', 179.9],
      [2, 'w', 3605],
      [3, 'b', 170],
    ]);
    expect(review.moves[0]?.comment.pt).toContain('Qh4#');
    expect(review.moves[2]).toMatchObject({ quality: 'best', accuracy: 100, comment: { pt: 'Xeque-mate.', en: 'Checkmate.' } });
    expect(review.turningPoints).toEqual([1, 2]);
    expect(review.summary.pt).toContain('As pretas venceram por xeque-mate.');
    expect(review.tips.w.length).toBeGreaterThanOrEqual(2);
    expect(review.tips.b.length).toBeGreaterThanOrEqual(2);
  });

  it('vale empate quando a partida termina por repetição, mesmo com vantagem da engine', async () => {
    const pgn = '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2';
    const parsed = parseGame(pgn);
    const evals = parsed.positions.map((fen) => evalOf(fen, line(cp(-500), new Chess(fen).turn() === 'w' ? 'e2e4' : 'f6g8')));
    const game = gameOf(pgn, { result: '1/2-1/2' });
    const canceled = buildReview(game, parsed, evals, 14, undefined, undefined, AbortSignal.abort());
    await expect(canceled).rejects.toMatchObject({ name: 'AbortError' });
    const { moves } = await buildReview(game, parsed, evals, 14);
    const last = moves.at(-1);
    expect(last?.scoreAfter).toEqual(cp(0));
    expect(last?.comment.pt).toContain('repetição de posição');
    expect(last?.quality).toBe('blunder');
  });
});

describe('tabuleiro e textos', () => {
  it('avalia trocas só com lances legais', () => {
    // Torre por bispo.
    expect(exchange('4k3/8/2p5/3r4/4B3/8/8/4K3 w - - 0 1', 'd5').gain).toBe(2);
    // Bispo cravado no rei não captura.
    expect(exchange('4r1k1/8/8/3n4/4B3/8/8/4K3 w - - 0 1', 'd5')).toEqual({ gain: 0, capture: null });
  });

  it('reveza as frases de um padrão em ordem fixa', () => {
    const text = phrase('x', both('a', 'A'), both('b', 'B'));
    const run = (start?: number) => {
      const pick = picker(start);
      return [pick(text), pick(phrase('outro', both('z', 'Z'))), pick(text), pick(text)].map(({ pt }) => pt);
    };
    expect(run()).toEqual(['a', 'z', 'b', 'a']);
    expect(run(1)).toEqual(['b', 'z', 'a', 'b']);
  });
});

describe('coach', () => {
  it('erra mais quanto menor o nível', () => {
    const lines = [line(cp(30), 'e2e4'), line(cp(-300), 'b1a3'), line(cp(-800), 'g2g4')];
    const bestShare = (elo: number) => {
      let hits = 0;
      for (let i = 0; i < 200; i++) if (pickHumanMove(new Chess(), lines, elo, () => i / 200) === 'e2e4') hits++;
      return hits / 200;
    };
    expect(bestShare(100)).toBeLessThan(bestShare(600));
    expect(bestShare(600)).toBeLessThan(bestShare(1200));
    expect(bestShare(100)).toBeGreaterThan(0.33);
  });
});

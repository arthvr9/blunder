import { describe, expect, it } from 'vitest';

import type { MoveQuality } from '@/types';

import { playLine } from './board';
import { parseBook, positionKey } from './openings';
import { allowedMate, decideQuality, wastedChance } from './score';
import { cp, evalOf, judge, line, mate } from './test-helpers';

const moveOf = (fen: string, uci: string) => {
  const move = playLine(fen, [uci])[0];
  if (!move) throw new Error('lance de teste ilegal');
  return move;
};

describe('prioridade entre as classes', () => {
  const facts: Parameters<typeof decideQuality>[0] = {
    loss: 0,
    isEngineMove: false,
    onlyMove: false,
    threwStalemate: false,
    special: null,
    allowedMate: null,
    wastedChance: false,
    inBook: false,
  };
  it.each<[MoveQuality, Partial<typeof facts>]>([
    ['best', { onlyMove: true, loss: 40, special: 'great', inBook: true }],
    ['blunder', { threwStalemate: true, special: 'brilliant', loss: 50, wastedChance: true }],
    ['brilliant', { special: 'brilliant', inBook: true }],
    ['great', { special: 'great', inBook: true }],
    ['tricky', { special: 'tricky', inBook: true }],
    ['miss', { loss: 35, wastedChance: true, inBook: true }],
    ['blunder', { loss: 35, inBook: true }],
    ['mistake', { loss: 25, inBook: true }],
    ['inaccuracy', { loss: 15, inBook: true, wastedChance: true }],
    ['mistake', { loss: 2, allowedMate: 'mistake', inBook: true }],
    ['blunder', { loss: 40, allowedMate: 'mistake' }],
    ['book', { loss: 8, inBook: true }],
    ['book', { isEngineMove: true, inBook: true }],
    ['best', { isEngineMove: true, loss: 12 }],
    ['good', { loss: 8 }],
  ])('%s: %o', (quality, given) => {
    expect(decideQuality({ ...facts, ...given })).toBe(quality);
  });
});

describe('brilliant', () => {
  // Morphy, 1858: 16. Qb8+ Nxb8 17. Rd8#
  const OPERA = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';
  const opera = (second: ReturnType<typeof cp>) =>
    judge(
      OPERA,
      'b3b8',
      [line(mate(2, 'w'), 'b3b8 d7b8 d1d8'), line(second, 'b3b7 f7f6 g5e3')],
      [line(mate(1, 'w'), 'd7b8 d1d8')],
    );

  it('reconhece o sacrifício de dama e diz o que acontece se aceitar', () => {
    expect(opera(cp(239))).toMatchObject({
      quality: 'brilliant',
      accuracy: 100,
      tip: null,
      motif: null,
      comment: {
        pt: 'Sacrifica a dama em b8: depois de Nxb8, Rd8# é xeque-mate.',
        en: 'Sacrifices the queen on b8: after Nxb8, Rd8# is checkmate.',
      },
    });
  });

  it('não premia sacrifício desnecessário, com outra opção totalmente ganha', () => {
    expect(opera(cp(1500)).quality).toBe('best');
    expect(opera(mate(2, 'w')).quality).toBe('best');
  });

  // Mate de Legal: 5. Nxe5 deixa a dama em d1 à mercê do bispo.
  const LEGAL = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
  const legal = (probes: Parameters<typeof judge>[4]) =>
    judge(
      LEGAL,
      'f3e5',
      [line(cp(227), 'f3e5 d6e5 d1g4'), line(cp(94), 'd2d4 b8c6 d4e5')],
      [line(cp(233), 'd6e5 d1g4 b8c6'), line(cp(267), 'g4e6 c4e6 d6e5')],
      probes,
    );
  const accepted = playLine(LEGAL, ['f3e5', 'g4d1'])[1]?.after ?? '';

  it('pede a busca que falta quando a captura não está nas linhas', () => {
    const missing = new Set<string>();
    expect(legal({ probes: { known: new Map(), missing } }).quality).toBe('best');
    expect([...missing]).toEqual([accepted]);
  });

  it('só confirma se a posição depois de aceito for boa', () => {
    const withReply = (reply: ReturnType<typeof line>) =>
      legal({ probes: { known: new Map([[accepted, evalOf(accepted, reply)]]) } });
    const right = withReply(line(mate(2, 'w'), 'c4f7 e8e7 c3d5'));
    expect(right.quality).toBe('brilliant');
    expect(right.comment.pt).toContain('Deixa a dama em d1 à disposição de propósito: depois de Bxd1, Bxf7+');
    expect(withReply(line(cp(-700), 'c4f7 e8e7 e5d3')).quality).toBe('best');
  });

  it('troca igual, recaptura e peça já perdida não são sacrifício', () => {
    const trade = judge(
      'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      'b5c6',
      [line(cp(30), 'b5c6 d7c6 e1g1'), line(cp(20), 'e1g1 g8f6 d2d3')],
      [line(cp(30), 'd7c6 e1g1 g8f6')],
    );
    expect(trade.quality).toBe('best');

    // A dama toma em d5 e um peão a retoma; recapturar não é oferecer.
    const fen = '4k3/8/2p5/3r4/4B3/8/8/4K3 w - - 0 1';
    const previous = moveOf('4k3/8/2p5/3N4/3rB3/8/8/4K3 b - - 0 1', 'd4d5');
    const review = judge(fen, 'e4d5', [line(cp(20), 'e4d5 c6d5')], [line(cp(20), 'c6d5 e1d2')]);
    expect(judge(fen, 'e4d5', [line(cp(20), 'e4d5 c6d5')], [line(cp(20), 'c6d5 e1d2')], {
      previous: { move: previous, review },
    }).quality).toBe('best');

    // O cavalo encurralado em a8 cai de qualquer jeito.
    const lost = judge(
      'N3k3/1p6/1b6/8/8/8/6PP/r5RK w - - 0 1',
      'h2h3',
      [line(cp(0), 'h2h3 a1a8 g1f1'), line(cp(-150), 'g2g3 a1a8')],
      [line(cp(0), 'a1a8 g1f1 e8e7')],
    );
    expect(lost.quality).not.toBe('brilliant');
  });

  it('em xeque é defesa, não oferta', () => {
    const forced = judge(
      '1R3N2/5rpk/p3pp1p/1b1p4/r5PP/6K1/8/8 b - - 9 41',
      'f7f8',
      [line(cp(-840), 'f7f8 b8f8 h6h5'), line(mate(8, 'w'), 'h7g8 f8g6 g8h7')],
      [line(cp(-850), 'b8f8 b5e2 g4g5')],
    );
    expect(forced.quality).toBe('best');
  });
});

describe('great', () => {
  const FORK = 'rnb1k2r/ppppnppp/8/4Pq2/1P3P2/3N4/P1PP3P/RNBQKB1R b KQkq - 0 9';
  const best = line(cp(-21), 'f5e4 d1e2 e4h1 c1b2 b7b6 b1c3');
  const after = [line(cp(-21), 'd1e2 e4h1 c1b2 b7b6 b1c3')];

  it('destaca o único lance que segura a posição', () => {
    const review = judge(FORK, 'f5e4', [best, line(cp(454), 'b8c6 f1g2 d7d5')], after);
    expect(review.quality).toBe('great');
    expect(review.comment).toEqual({
      pt: 'Ataca ao mesmo tempo o rei em e1 e a torre em h1. O único lance que mantém o equilíbrio: com Nbc6, a segunda opção, as brancas ficam melhor (4,5 peões).',
      en: 'Attacks the king on e1 and the rook on h1 at the same time. The only move that keeps the balance: after Nbc6, the next best, White is better (4.5 pawns).',
    });
  });

  it('não vale quando a segunda opção também serve', () => {
    expect(judge(FORK, 'f5e4', [best, line(cp(60), 'b8c6 f1g2 d7d5')], after).quality).toBe('best');
  });

  it('não vale peça de graça, peça atacada que recua nem fuga de xeque', () => {
    const queen = judge(
      'rnbqkbnr/pppp1p1p/4p1p1/6Q1/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 3',
      'd8g5',
      [line(cp(-929), 'd8g5 g1f3 g5d8'), line(cp(-16), 'f8g7 h2h4')],
      [line(cp(-929), 'g1f3 g5d8 b1c3')],
    );
    expect(queen.quality).toBe('best');
    const retreat = judge(
      'rnbk1bnr/ppp4p/5p2/4p1p1/4P2B/8/PPP2PPP/RN2KBNR w KQ - 0 7',
      'h4g3',
      [line(cp(12), 'h4g3 c8e6 b1c3'), line(cp(-358), 'h4g5 f6g5 g1f3')],
      [line(cp(16), 'c8e6 b1c3 b8d7')],
    );
    expect(retreat.quality).toBe('best');
    const escape = judge(
      '4k3/8/8/8/7b/8/4r3/R3K1N1 w - - 0 1',
      'e1e2',
      [line(cp(150), 'e1e2 e8e7'), line(cp(-900), 'e1f1 e2e1')],
      [line(cp(150), 'e8e7 e2d3')],
    );
    expect(escape.quality).toBe('best');
    // A dama atacada em h5 sai capturando, com xeque e ataque à torre: todo mundo joga.
    const capture = judge(
      'rnbqkbnr/pppp1p1p/6p1/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3',
      'h5e5',
      [line(cp(600), 'h5e5 d8e7 e5h8'), line(cp(-50), 'h5f3 g8f6')],
      [line(cp(600), 'd8e7 e5h8 g8f6')],
    );
    expect(capture.quality).toBe('best');
  });
});

describe('tricky', () => {
  // Morphy, 1858: 7. Qb3 deixa o peão de e4, e quem toma leva mate.
  const FEN = 'rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R w KQkq - 2 7';
  const before = [line(cp(247), 'f3b3 f8c5 c4f7'), line(cp(120), 'b1c3 f8b4')];
  const trap = line(mate(2, 'w'), 'f6e4 c4f7 e8e7 b3e6');
  const safe = line(cp(250), 'f8c5 c4f7 e8e7 f7c4');

  it('conta a isca, o castigo e a resposta certa, mesmo com mais de uma defesa', () => {
    const review = judge(FEN, 'f3b3', before, [safe, line(cp(330), 'd8e7 b3b7 e7b4'), trap]);
    expect(review.quality).toBe('tricky');
    expect(review.comment).toEqual({
      pt: 'Arma uma cilada: Nxe4 parece ganhar o peão em e4, mas perde para Bxf7+, com mate em 2. O certo é responder com Bc5.',
      en: 'Sets a trap: Nxe4 looks like it wins the pawn on e4, but loses to Bxf7+, with mate in 2. The right reply is Bc5.',
    });
    const only = judge(FEN, 'f3b3', before, [safe, trap]);
    expect(only.comment.pt).toContain('Só Bc5 segura a posição.');
  });

  it('pede a busca da isca que não está nas linhas', () => {
    const missing = new Set<string>();
    judge(FEN, 'f3b3', before, [safe, line(cp(330), 'd8e7 b3b7 e7b4')], { probes: { known: new Map(), missing } });
    expect([...missing]).toEqual([playLine(FEN, ['f3b3', 'f6e4'])[1]?.after]);
  });

  it('não vale se morder a isca custa pouco ou se o castigo não aparece na linha', () => {
    expect(judge(FEN, 'f3b3', before, [safe, line(cp(300), 'f6e4 c4f7 e8e7')]).quality).toBe('best');
    expect(judge(FEN, 'f3b3', before, [safe, line(cp(700), 'f6e4 e1g1 f8e7 b1c3')]).quality).toBe('best');
  });

  it('ameaça à vista não é cilada: a dama atacada ou o mate em um caem de qualquer jeito', () => {
    const queen = judge(
      'rnb1kb1r/p1pp1ppp/5n2/1B6/4Pp1q/8/PPPP2PP/RNBQ1KNR w kq - 1 6',
      'g1f3',
      [line(cp(30), 'g1f3 h4h6 b1c3'), line(cp(-20), 'd1e1 h4e1')],
      [line(cp(20), 'h4h6 b1c3 c8b7'), line(cp(800), 'f6e4 f3h4 f8e7 h4f5')],
    );
    expect(queen.quality).toBe('best');
    const threat = judge(
      'rnb1k1nr/ppp2Npp/5q2/b7/2BPp3/2P5/PP3PPP/RNBQK2R b KQkq - 0 7',
      'e4e3',
      [line(cp(680), 'e4e3 c1e3 f6c6'), line(cp(690), 'b8c6 f7h8')],
      [line(cp(700), 'c1e3 f6c6 f7h8'), line(mate(1, 'b'), 'f7h8 f6f2')],
    );
    expect(threat.quality).toBe('best');
  });

  it('não vale se a única resposta for a captura óbvia', () => {
    const review = judge(
      'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      'b5c6',
      [line(cp(30), 'b5c6 d7c6 e1g1'), line(cp(20), 'e1g1 g8f6 d2d3')],
      [line(cp(30), 'd7c6 e1g1 g8f6'), line(cp(300), 'g8f6 c6b7')],
    );
    expect(review.quality).toBe('best');
  });
});

describe('miss', () => {
  // As brancas largaram a dama em g5.
  const PREVIOUS = 'rnbqkbnr/pppp1p1p/4p1p1/7Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3';
  const GIFT = 'rnbqkbnr/pppp1p1p/4p1p1/6Q1/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 3';
  const gift = { move: moveOf(PREVIOUS, 'h5g5'), review: judge(PREVIOUS, 'h5g5', [line(cp(0), 'h5f3 b8c6')], [line(cp(-929), 'd8g5 g1f3')]) };
  const best = [line(cp(-929), 'd8g5 g1f3 g5d8 b1c3'), line(cp(-16), 'f8g7 h2h4')];

  it('marca a chance perdida e explica qual era', () => {
    const review = judge(GIFT, 'f7f5', best, [line(cp(-7), 'g5d8 e8d8 e4e5')], { previous: gift });
    expect(review.quality).toBe('miss');
    expect(review.comment).toEqual({
      pt: 'O adversário errou com Qg5, mas a chance passou. Deixou de capturar a dama em g5, que estava sem defesa: Qxg5.',
      en: 'The opponent slipped with Qg5, but the chance got away. Missed a free capture: Qxg5 takes the queen on g5, which had no defender.',
    });
  });

  it('continua erro se piora a posição, se o adversário não errou ou se não se conhece o lance anterior', () => {
    const worse = [line(cp(400), 'g5d8 e8d8 e4e5')];
    expect(judge(GIFT, 'f7f5', best, worse, { previous: gift }).quality).toBe('blunder');
    const fine = { ...gift, review: { ...gift.review, quality: 'good' as const } };
    expect(judge(GIFT, 'f7f5', best, [line(cp(-7), 'g5d8 e8d8')], { previous: fine }).quality).toBe('blunder');
    expect(judge(GIFT, 'f7f5', best, [line(cp(-7), 'g5d8 e8d8')]).quality).toBe('blunder');
  });

  it('exige vantagem clara antes do lance', () => {
    expect(wastedChance('blunder', 50, 90, 50)).toBe(true);
    expect(wastedChance('blunder', 30, 55, 30)).toBe(false);
    expect(wastedChance('inaccuracy', 50, 90, 50)).toBe(false);
    expect(wastedChance('blunder', 50, 90, 40)).toBe(false);
  });
});

describe('permitir mate', () => {
  const FEN = 'r5k1/5ppp/8/8/8/8/5PPP/7K w - - 0 1';
  const best = line(cp(-622), 'h2h3 h7h6 h1h2');
  const mated = [line(mate(1, 'b'), 'a8a1')];

  it('é erro mesmo quando a posição já era ruim, e o texto diz como evitar', () => {
    const review = judge(FEN, 'f2f3', [best], mated);
    expect(review.quality).toBe('blunder');
    expect(review.comment).toEqual({
      pt: 'Permite xeque-mate já na resposta: Ra1#. h3 evitava esse mate.',
      en: 'Allows checkmate right away: Ra1#. The way to prevent it was h3.',
    });
    expect(allowedMate(cp(-800), mate(5, 'b'), 'w')).toBe('mistake');
    expect(allowedMate(cp(-1500), mate(5, 'b'), 'w')).toBe('inaccuracy');
    expect(allowedMate(cp(-1500), mate(3, 'b'), 'w')).toBe('mistake');
  });

  it('não vale se já havia mate, nem se a busca tinha visto o lance sem achar mate', () => {
    expect(judge(FEN, 'f2f3', [line(mate(4, 'b'), 'h2h3 a8a1')], mated).quality).toBe('best');
    const long = [line(mate(9, 'b'), 'a8a1 h1h2')];
    expect(judge(FEN, 'h2h3', [line(cp(-1500), 'g2g3 h7h6'), line(cp(-1520), 'h2h3 h7h6')], long).quality).toBe('best');
    expect(judge(FEN, 'h2h3', [line(cp(-1500), 'g2g3 h7h6')], long).quality).toBe('inaccuracy');
  });
});

describe('book', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const after = moveOf(START, 'g2g4').after;
  const book = parseBook([`${positionKey(after)} A00 Grob Opening`]);
  const grob = (score: number) =>
    judge(START, 'g2g4', [line(cp(30), 'e2e4 e7e5')], [line(cp(score), 'd7d5 f1g2')], { book });

  it('marca teoria sem descontar precisão, mas nunca esconde um erro', () => {
    expect(grob(-40)).toMatchObject({ quality: 'book', accuracy: 100, tip: null });
    expect(grob(-40).comment.pt).toContain('Grob Opening');
    expect(grob(-110).quality).toBe('inaccuracy');
    expect(grob(-600).quality).toBe('blunder');
  });

  it('ignora os contadores do FEN, para reconhecer transposições', () => {
    expect(positionKey(after)).toBe(positionKey(after.replace(/\d+ \d+$/, '7 12')));
    expect(positionKey(after)).not.toBe(positionKey(START));
  });
});

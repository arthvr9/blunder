import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLang } from '@/i18n';

import { describeMove, figurine, moveLabel } from './notation';
import { describeScore, formatScore, winPercent } from './score';

describe('winPercent', () => {
  it('é 50 na igualdade, simétrico, e 0/100 no mate', () => {
    expect(winPercent({ type: 'cp', value: 0 })).toBe(50);
    const up = winPercent({ type: 'cp', value: 300 });
    expect(up).toBeCloseTo(75.1, 1);
    expect(up + winPercent({ type: 'cp', value: -300 })).toBeCloseTo(100);
    expect(winPercent({ type: 'mate', moves: 3, winner: 'w' })).toBe(100);
    expect(winPercent({ type: 'mate', moves: 0, winner: 'b' })).toBe(0);
  });
});

describe('formatScore', () => {
  it.each([
    [{ type: 'cp', value: 130 }, '+1,3'],
    [{ type: 'cp', value: -45 }, '−0,5'],
    [{ type: 'cp', value: -4 }, '0,0'],
    [{ type: 'mate', moves: 3, winner: 'w' }, 'M3'],
    [{ type: 'mate', moves: 3, winner: 'b' }, '−M3'],
    [{ type: 'mate', moves: 0, winner: 'b' }, 'Mate'],
  ] as const)('%o vira %s', (score, text) => expect(formatScore(score)).toBe(text));

  it('descreve o lado certo', () => {
    expect(describeScore({ type: 'cp', value: -130 })).toBe('pretas um pouco melhor');
    expect(describeScore({ type: 'cp', value: 420 })).toBe('brancas muito melhor');
    expect(describeScore({ type: 'cp', value: -30 })).toBe('jogo equilibrado');
    expect(describeScore({ type: 'mate', moves: 2, winner: 'w' })).toBe('brancas dão mate em 2');
  });
});

describe('notação', () => {
  it('troca só letras de peça em lances, sem tocar em palavras', () => {
    expect(figurine('Rainha? Não: Nbd7, Rxe8+ e e8=Q# ou O-O.')).toBe(
      'Rainha? Não: ♘bd7, ♖xe8+ e e8=♕# ou O-O.',
    );
  });
  it.each([
    ['Nf3', 'Cavalo para f3'],
    ['Qxd5+', 'Dama captura em d5, com xeque'],
    ['exd8=Q#', 'Peão captura em d8 e vira dama, com mate'],
    ['O-O-O', 'Roque grande'],
    ['Rae1', 'Torre para e1'],
  ])('%s em palavras: %s', (san, text) => expect(describeMove(san)).toBe(text));
  it('numera pelo FEN', () => {
    const fenBefore = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 12';
    expect(moveLabel({ color: 'b', san: 'Nf6', fenBefore })).toBe('12… ♘f6');
  });
});

describe('em inglês', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { setItem: () => undefined });
    setLang('en');
  });
  afterEach(() => {
    setLang('pt');
    vi.unstubAllGlobals();
  });

  it('usa ponto decimal e lê o lance e a avaliação', () => {
    expect(formatScore({ type: 'cp', value: -1234 })).toBe('−12.3');
    expect(describeScore({ type: 'cp', value: 200 })).toBe('white is better');
    expect(describeScore({ type: 'mate', moves: 2, winner: 'b' })).toBe('black has mate in 2');
    expect(describeMove('exd8=Q+')).toBe('Pawn takes on d8 and becomes a queen, check');
  });
});

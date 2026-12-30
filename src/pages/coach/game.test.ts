import { Chess, DEFAULT_POSITION } from 'chess.js';
import { describe, expect, it } from 'vitest';

import { gameFromPgn } from '@/data/pgn';
import { both } from '@/i18n';
import type { MoveQuality, MoveReview } from '@/types';

import {
  coachReducer,
  currentFen,
  gameToPgn,
  newGame,
  outcomeOf,
  pauseBeforeReply,
  phaseOf,
  readFen,
  type CoachGame,
} from './game';
import { hintFor } from './hint';

const review = (fenBefore: string, uci: string, quality: MoveQuality): MoveReview => {
  const score = { type: 'cp' as const, value: 0 };
  return {
    ply: 1, color: 'w', san: '', uci, fenBefore, fenAfter: '', scoreBefore: score, scoreAfter: score,
    winBefore: 50, winAfter: 50, accuracy: 100, quality, alternatives: [], comment: both('', ''), tip: null, motif: null,
    clockSeconds: null,
  };
};

const play = (game: CoachGame, uci: string, quality: MoveQuality = 'good'): CoachGame => {
  const move = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  const moved = coachReducer(game, { type: 'play', move });
  return coachReducer(moved, {
    type: 'judged',
    fen: currentFen(moved),
    review: review(currentFen(game), uci, quality),
  });
};
const reply = (game: CoachGame, uci: string) =>
  coachReducer(game, { type: 'reply', fen: currentFen(game), uci });
const undo = (game: CoachGame) => coachReducer(game, { type: 'undo' });

describe('partida contra o coach', () => {
  it('espera antes de responder, mais tempo quando há o que ler', () => {
    const start = newGame(DEFAULT_POSITION, 'w', 0);
    expect(pauseBeforeReply(start)).toBe(0);
    const quiet = pauseBeforeReply(play(start, 'e2e4', 'best'));
    expect(quiet).toBeGreaterThan(1000);
    expect(pauseBeforeReply(play(start, 'e2e4', 'inaccuracy'))).toBeGreaterThan(quiet);
    const warned = play(start, 'f2f3', 'miss');
    expect(phaseOf(warned)).toBe('warning');
    expect(pauseBeforeReply(coachReducer(warned, { type: 'accept' }))).toBe(0);
  });

  it('segue lance, julgamento e resposta, e para diante de um erro grave', () => {
    let game = newGame(DEFAULT_POSITION, 'w', 0);
    expect(phaseOf(game)).toBe('user');
    expect(phaseOf(coachReducer(game, { type: 'play', move: { from: 'e2', to: 'e4' } }))).toBe('judging');
    game = play(game, 'e2e4', 'blunder');
    expect(phaseOf(game)).toBe('warning');
    expect(reply(game, 'e7e5')).toBe(game);
    game = reply(coachReducer(game, { type: 'accept' }), 'e7e5');
    expect(phaseOf(game)).toBe('user');
    expect(phaseOf(play(game, 'g1f3', 'mistake'))).toBe('warning');
  });

  it('volta até a vez do usuário e ignora resposta atrasada', () => {
    const start = newGame(DEFAULT_POSITION, 'w', 0);
    const waiting = play(start, 'e2e4');
    expect(undo(waiting)).toEqual(start);
    expect(undo(reply(waiting, 'e7e5'))).toEqual(start);
    expect(coachReducer(start, { type: 'reply', fen: currentFen(waiting), uci: 'e7e5' })).toBe(start);
    expect(coachReducer(start, { type: 'judged', fen: currentFen(waiting), review: review('', '', 'best') })).toBe(start);
  });

  it('de pretas, o coach começa e o primeiro lance dele não volta', () => {
    const start = newGame(DEFAULT_POSITION, 'b', 0);
    expect(phaseOf(start)).toBe('replying');
    const opened = reply(start, 'd2d4');
    expect(undo(opened)).toBe(opened);
    expect(undo(reply(play(opened, 'd7d5'), 'c2c4'))).toEqual(opened);
  });

  it('conta a repetição pelo histórico e a desfaz ao voltar', () => {
    let game = newGame(DEFAULT_POSITION, 'w', 0);
    for (let i = 0; i < 2; i++) {
      game = reply(play(game, 'g1f3'), 'g8f6');
      game = reply(play(game, 'f3g1'), 'f6g8');
    }
    expect(outcomeOf(game)?.reason).toBe('repetition');
    expect(phaseOf(undo(game))).toBe('user');
  });

  it.each([
    ['mate', '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1', 'f7g7', 'w'],
    ['stalemate', '7k/8/5QK1/8/8/8/8/8 w - - 0 1', 'f6f7', null],
    ['material', '7k/8/8/8/8/8/3p4/4K3 w - - 0 1', 'e1d2', null],
    ['fifty', '7k/8/8/8/8/8/8/R3K3 w - - 99 80', 'a1a2', null],
  ])('termina por %s', (reason, fen, uci, winner) => {
    const game = coachReducer(newGame(fen, 'w', 0), {
      type: 'play',
      move: { from: uci.slice(0, 2), to: uci.slice(2, 4) },
    });
    expect(outcomeOf(game)).toEqual({ reason, winner });
    expect(phaseOf(game)).toBe('over');
  });

  it('gera um PGN com posição própria que a importação lê de volta', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 4 30';
    let game = reply(play(newGame(fen, 'b', Date.UTC(2026, 11, 28, 15)), 'h7h6'), 'a1a8');
    game = coachReducer(play(game, 'g8h7'), { type: 'resign' });
    const saved = gameFromPgn(gameToPgn(game, null));
    expect(saved).toMatchObject({ result: '1-0', white: { username: 'Coach' }, black: { username: 'Você' } });
    expect(saved.termination).toEqual(both('Coach venceu por desistência', 'Coach won by resignation'));
    expect(saved.endTime).toBe(Date.UTC(2026, 11, 28, 15));
    const chess = new Chess();
    chess.loadPgn(saved.pgn);
    expect(chess.getHeaders()).toMatchObject({ SetUp: '1', FEN: fen });
    expect(chess.fen()).toBe(currentFen(game));
  });

  it('grava o fim da partida de um jeito que a importação traduz', () => {
    const drawn = coachReducer(newGame('7k/8/5QK1/8/8/8/8/8 w - - 0 1', 'w', 0), {
      type: 'play',
      move: { from: 'f6', to: 'f7' },
    });
    expect(gameFromPgn(gameToPgn(drawn, 'eu'))).toMatchObject({
      result: '1/2-1/2',
      termination: both('Empate por afogamento', 'Draw by stalemate'),
    });
  });

  it('recusa FEN ilegível ou com o rei que não joga em xeque', () => {
    expect(readFen('abc')).toHaveProperty('error');
    expect(readFen('4k3/8/8/8/8/8/8/4RK2 w - - 0 1')).toHaveProperty('error');
    expect(readFen(DEFAULT_POSITION)).toEqual({ fen: DEFAULT_POSITION });
  });
});

describe('dica', () => {
  it('aponta a peça sem contar o destino, e descreve a situação', () => {
    const start = hintFor(DEFAULT_POSITION, 'g1f3');
    expect(start.clue).toEqual(
      both('Procure um lance com seu cavalo em g1.', 'Look for a move with your knight on g1.'),
    );
    expect(start.san).toBe('Nf3');
    expect(hintFor('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1', 'f7g7').clue.pt).toContain('xeque-mate');
    expect(hintFor('3rk3/8/8/8/3R4/8/8/4K3 w - - 0 1', 'd4e4').clue.pt).toContain(
      'Sua torre em d4 está sob ataque e sem defesa',
    );
  });
});

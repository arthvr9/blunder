// A partida em andamento, guardada neste navegador para continuar depois.
import { DEFAULT_POSITION } from 'chess.js';

import { REVIEW_VERSION, type Color, type MoveReview } from '@/types';

import { addMove, moveOf, newGame, readFen, type CoachGame, type TimeControl } from './game';
import { lineOf } from './lines';

export type ColorChoice = Color | 'sorteio';
/** O que foi escolhido antes de começar. "Jogar de novo" usa o mesmo, sorteando a cor outra vez. */
export type Setup = {
  startFen: string;
  color: ColorChoice;
  time: TimeControl | null;
  line: string | null;
};
export type Session = { setup: Setup; game: CoachGame };

const KEY = 'coach-partida';
// Os lances levam a análise junto: mudou o formato dela, a partida salva deixa de valer.
const VERSION = `1.${REVIEW_VERSION}`;

export function begin(setup: Setup): Session {
  const color = setup.color === 'sorteio' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.color;
  const line = setup.startFen === DEFAULT_POSITION ? setup.line : null;
  return { setup, game: newGame(setup.startFen, color, Date.now(), { time: setup.time, line }) };
}

/** null apaga. */
export function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...session }));
    else localStorage.removeItem(KEY);
  } catch {
    // Sem espaço ou sem permissão: a partida continua, só não volta depois.
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isColor = (value: unknown): value is Color => value === 'w' || value === 'b';
const isText = (value: unknown) =>
  isObject(value) && typeof value.pt === 'string' && typeof value.en === 'string';

function readTime(value: unknown): TimeControl | null {
  if (!isObject(value) || !isTime(value.base) || !isTime(value.increment)) return null;
  return { base: value.base, increment: value.increment };
}

// A versão já garante o formato; isto barra texto estragado, que travaria a tela a cada visita.
const isReview = (value: unknown): value is MoveReview =>
  isObject(value) &&
  typeof value.quality === 'string' &&
  isText(value.comment) &&
  (value.tip === null || isText(value.tip)) &&
  isObject(value.scoreAfter) &&
  Array.isArray(value.alternatives);

/** Lê o texto salvo. Os lances são refeitos um a um, então o que não for legal invalida tudo. */
export function parseSession(text: string | null): Session | null {
  try {
    const saved: unknown = JSON.parse(text ?? 'null');
    if (!isObject(saved) || saved.version !== VERSION) return null;
    const { setup, game } = saved;
    if (!isObject(setup) || !isObject(game) || !isColor(game.userColor)) return null;
    if (typeof game.startFen !== 'string' || !isTime(game.startedAt)) return null;
    if (!Array.isArray(game.moves) || 'error' in readFen(game.startFen)) return null;

    const time = readTime(game.clock);
    const line = typeof game.line === 'string' ? (lineOf(game.line)?.id ?? null) : null;
    let played = newGame(game.startFen, game.userColor, game.startedAt, { time, line });
    for (const move of game.moves as unknown[]) {
      if (!isObject(move) || typeof move.uci !== 'string') return null;
      const { uci, review, clock } = move;
      if (review !== null && !isReview(review)) return null;
      played = addMove(played, moveOf(uci)); // lança se for ilegal
      const last = played.moves.at(-1);
      if (!last) return null;
      const kept = { ...last, review, clock: isTime(clock) ? clock : null };
      played = { ...played, moves: [...played.moves.slice(0, -1), kept] };
    }
    if (time) {
      const left = isObject(game.clock) && isObject(game.clock.left) ? game.clock.left : {};
      if (!isTime(left.w) || !isTime(left.b)) return null;
      played = { ...played, clock: { ...time, left: { w: left.w, b: left.b } } };
    }
    return {
      game: { ...played, accepted: game.accepted === true, resigned: false },
      setup: {
        startFen: played.startFen,
        color: setup.color === 'sorteio' || isColor(setup.color) ? setup.color : played.userColor,
        time: readTime(setup.time),
        line,
      },
    };
  } catch {
    return null;
  }
}

export const loadSession = (): Session | null => parseSession(localStorage.getItem(KEY));

import { both, type Localized } from '@/i18n';
import {
  isError,
  type Color,
  type Game,
  type GameReview,
  type Motif,
  type MoveReview,
} from '@/types';

import { sideOf } from '../review/side';

/** Uma partida do usuário, já do ponto de vista dele. */
export type Played = {
  game: Game;
  side: Color;
  /** null: a partida não terminou. */
  points: 0 | 0.5 | 1 | null;
  accuracy: number;
  rating: number | null;
  errors: MoveReview[];
};

export function pointsOf(game: Game, side: Color): Played['points'] {
  if (game.result === '*') return null;
  if (game.result === '1/2-1/2') return 0.5;
  return game.result === (side === 'w' ? '1-0' : '0-1') ? 1 : 0;
}

/**
 * Partidas do usuário, da mais recente à mais antiga. As contra o coach ficam de fora: com dica e
 * lance de volta, elas não dizem como ele joga sozinho.
 */
export function playedBy(
  username: string | null,
  reviewed: { game: Game; review: GameReview }[],
): Played[] {
  return reviewed.flatMap(({ game, review }) => {
    const side = sideOf(game, username);
    if (!side || game.pgn.includes('[Event "Blunder coach"]')) return [];
    return [
      {
        game,
        side,
        points: pointsOf(game, side),
        accuracy: review.accuracy[side],
        rating: review.rating[side]?.value ?? null,
        errors: review.moves.filter(({ color, quality }) => color === side && isError(quality)),
      },
    ];
  });
}

export type Tally = { games: number; points: number; accuracy: number };

function recordOf(played: Played[]): Tally {
  return {
    games: played.length,
    points: played.reduce((sum, { points }) => sum + (points ?? 0), 0),
    accuracy: played.reduce((sum, { accuracy }) => sum + accuracy, 0) / played.length,
  };
}

function groups<K>(played: Played[], keyOf: (one: Played) => K | null): [K, Played[]][] {
  const found = new Map<K, Played[]>();
  for (const one of played) {
    const key = keyOf(one);
    if (key !== null && one.points !== null) found.set(key, [...(found.get(key) ?? []), one]);
  }
  return [...found];
}

export const byColor = (played: Played[]): { color: Color; record: Tally }[] =>
  groups(played, ({ side }) => side)
    .map(([color, list]) => ({ color, record: recordOf(list) }))
    .sort((a, b) => b.color.localeCompare(a.color));

/**
 * "Sicilian Defense: Najdorf" (nosso livro) e "Sicilian Defense Najdorf" (chess.com) contam os dois
 * como "Sicilian Defense".
 */
const familyOf = (opening: string): string =>
  opening.match(/^.*?\b(Defense|Opening|Game|Gambit|System|Attack)\b/)?.[0] ??
  opening.replace(/[:,].*/, '');

/** Das mais às menos jogadas. */
export const byOpening = (played: Played[]): { name: string; record: Tally }[] =>
  groups(played, ({ game }) => game.opening && familyOf(game.opening))
    .map(([name, list]) => ({ name, record: recordOf(list) }))
    .sort((a, b) => b.record.games - a.record.games || a.name.localeCompare(b.name));

export const MOTIF_NAME: Record<Motif, Localized> = {
  stalemate: both('Afogou uma partida ganha', 'Stalemated a won game'),
  threwDraw: both('Deixou empatar', 'Let a win become a draw'),
  allowedMate: both('Permitiu mate', 'Allowed mate'),
  missedMate: both('Não viu um mate', 'Missed a mate'),
  hanging: both('Deixou peça solta', 'Left a piece hanging'),
  allowedFork: both('Sofreu ataque duplo', 'Allowed a double attack'),
  lostMaterial: both('Perdeu material', 'Lost material'),
  missedMaterial: both('Não pegou material de graça', 'Missed free material'),
  missedAttack: both('Não viu um ataque com xeque', 'Missed an attack with check'),
  missedChance: both('Não puniu o erro do outro', 'Didn’t punish a mistake'),
  exposedKing: both('Expôs o próprio rei', 'Exposed the king'),
  castling: both('Perdeu o roque cedo', 'Lost castling rights early'),
  development: both('Demorou a desenvolver', 'Developed too slowly'),
  other: both('Piorou a posição aos poucos', 'Drifted into a worse position'),
};

export type Habit = {
  motif: Motif;
  /** Em quantas partidas apareceu. */
  games: number;
  times: number;
  /** O caso mais recente, para rever. */
  latest: { gameId: string; ply: number };
};

/** Erros por tipo, do que aparece em mais partidas para o que aparece em menos. */
export function habits(played: Played[]): Habit[] {
  const found = new Map<Motif, Habit>();
  for (const { game, errors } of played) {
    const inGame = new Set<Motif>();
    for (const { motif, ply } of errors) {
      if (!motif) continue;
      const habit = found.get(motif) ?? {
        motif,
        games: 0,
        times: 0,
        latest: { gameId: game.id, ply },
      };
      habit.times++;
      if (!inGame.has(motif)) habit.games++;
      inGame.add(motif);
      found.set(motif, habit);
    }
  }
  return [...found.values()].sort((a, b) => b.games - a.games || b.times - a.times);
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** O tipo de erro mais comum da semana; com menos de 3 partidas nela, das últimas 10. */
export function weakSpot(
  played: Played[],
  now: number,
): { habit: Habit; games: number; thisWeek: boolean } | null {
  const week = played.filter(({ game }) => now - game.endTime < WEEK);
  const thisWeek = week.length >= 3;
  const sample = thisWeek ? week : played.slice(0, 10);
  // "Aos poucos" não diz o que treinar.
  const habit = habits(sample).find(({ motif }) => motif !== 'other');
  return habit ? { habit, games: sample.length, thisWeek } : null;
}

/** Média das últimas `size` partidas em cada ponto da série, que vem da mais antiga à mais nova. */
export const movingAverage = (values: number[], size: number): number[] =>
  values.map((_, i) => {
    const recent = values.slice(Math.max(0, i + 1 - size), i + 1);
    return recent.reduce((sum, value) => sum + value, 0) / recent.length;
  });

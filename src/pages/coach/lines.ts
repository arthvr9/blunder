import { both, type Localized } from '@/i18n';

import type { CoachGame } from './game';

/** Aberturas para praticar. Toda posição do caminho está no livro (src/engine/openings.json). */
export const LINES = [
  {
    id: 'italiana',
    name: both('Italiana', 'Italian Game'),
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6',
  },
  {
    id: 'espanhola',
    name: both('Espanhola', 'Ruy Lopez'),
    moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7',
  },
  {
    id: 'escocesa',
    name: both('Escocesa', 'Scotch Game'),
    moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6',
  },
  {
    id: 'siciliana',
    name: both('Siciliana', 'Sicilian Defense'),
    moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
  },
  {
    id: 'francesa',
    name: both('Francesa', 'French Defense'),
    moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7',
  },
  { id: 'caro-kann', name: both('Caro-Kann', 'Caro-Kann'), moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  {
    id: 'escandinava',
    name: both('Escandinava', 'Scandinavian Defense'),
    moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6',
  },
  {
    id: 'gambito-da-dama',
    name: both('Gambito da Dama', 'Queen’s Gambit'),
    moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7',
  },
  { id: 'eslava', name: both('Eslava', 'Slav Defense'), moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4' },
  { id: 'londres', name: both('Londres', 'London System'), moves: 'd4 d5 Nf3 Nf6 Bf4 c5 e3 Nc6' },
  {
    id: 'india-do-rei',
    name: both('Índia do Rei', 'King’s Indian Defense'),
    moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O',
  },
] as const;

export type LineId = (typeof LINES)[number]['id'];

export const lineOf = (id: string | null) => LINES.find((line) => line.id === id) ?? null;

/** Quantos lances da partida seguiram a linha desde o começo. */
function followed(game: CoachGame, line: string[]): number {
  const out = game.moves.findIndex(({ san }, i) => san !== line[i]);
  return out < 0 ? game.moves.length : out;
}

/** O lance (SAN) que a linha pede agora; null se ela acabou ou se a partida já saiu dela. */
export function nextInLine(game: CoachGame): string | null {
  const line = lineOf(game.line)?.moves.split(' ') ?? [];
  return followed(game, line) === game.moves.length ? (line[game.moves.length] ?? null) : null;
}

/** O que dizer sobre a linha depois do último lance do usuário: saiu dela agora ou chegou ao fim. */
export function lineNote(game: CoachGame): Localized | null {
  const chosen = lineOf(game.line);
  if (!chosen) return null;
  const line = chosen.moves.split(' ');
  const { pt, en } = chosen.name;
  const lastByUser = game.moves.findLastIndex(({ color }) => color === game.userColor);
  const same = followed(game, line);
  if (same === lastByUser && same < line.length) {
    return both(
      `Na linha (${pt}), o lance era ${line[same]}. Sem problema: a partida segue daqui.`,
      `The ${en} line goes ${line[same]} here. No problem, the game goes on from here.`,
    );
  }
  if (same >= line.length && lastByUser < line.length) {
    return both(
      `Você completou a linha (${pt}). Daqui em diante é partida normal.`,
      `That’s the whole ${en} line. From here on it’s a normal game.`,
    );
  }
  return null;
}

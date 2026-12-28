// Peças de texto nos dois idiomas. As frases ficam em pares both(pt, en), lado a lado.
import type { PieceSymbol, Square } from 'chess.js';

import { both, type Localized } from '@/i18n';
import type { Color, Score } from '@/types';

/** Formas equivalentes de dizer a mesma coisa. `key` identifica o padrão, para não repetir a forma. */
export type Phrase = { key: string; options: [Localized, ...Localized[]] };
export const phrase = (key: string, ...options: [Localized, ...Localized[]]): Phrase => ({ key, options });

export type Pick = (phrase: Phrase) => Localized;

/** Reveza as formas de cada padrão, em ordem fixa: a mesma partida dá sempre os mesmos textos. */
export function picker(start = 0): Pick {
  const used = new Map<string, number>();
  return ({ key, options }) => {
    const turn = used.get(key) ?? start;
    used.set(key, turn + 1);
    return options[turn % options.length] ?? options[0];
  };
}

/** Mesma transformação nos dois idiomas. */
export const map = (text: Localized, change: (text: string) => string): Localized =>
  both(change(text.pt), change(text.en));

export const join = (...parts: (Localized | null)[]): Localized => {
  const present = parts.filter((part) => part !== null);
  return both(present.map(({ pt }) => pt).join(' '), present.map(({ en }) => en).join(' '));
};

/** "defende o peão em e5" → "Defende o peão em e5." */
export const sentence = (clause: Localized): Localized =>
  map(clause, (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`);

export const PIECE: Record<PieceSymbol, Localized> = {
  p: both('o peão', 'the pawn'),
  n: both('o cavalo', 'the knight'),
  b: both('o bispo', 'the bishop'),
  r: both('a torre', 'the rook'),
  q: both('a dama', 'the queen'),
  k: both('o rei', 'the king'),
};

export const pieceOn = (type: PieceSymbol, square: Square): Localized =>
  both(`${PIECE[type].pt} em ${square}`, `${PIECE[type].en} on ${square}`);

export function listOf(items: Localized[]): Localized {
  const last = items.at(-1) ?? both('', '');
  if (items.length < 2) return last;
  const start = items.slice(0, -1);
  return both(
    `${start.map(({ pt }) => pt).join(', ')} e ${last.pt}`,
    `${start.map(({ en }) => en).join(', ')} and ${last.en}`,
  );
}

/** "as brancas" / "White": sujeito da frase. Em pt o verbo vai no plural; em en, no singular. */
export const SIDE: Record<Color, Localized> = { w: both('as brancas', 'White'), b: both('as pretas', 'Black') };
export const SIDE_NAME: Record<Color, Localized> = { w: both('brancas', 'White'), b: both('pretas', 'Black') };

export const decimal = (value: number): Localized =>
  both(value.toFixed(1).replace('.', ','), value.toFixed(1));

/** Tamanho da vantagem em peões: "1,8 peão", "2.4 pawns". */
export function pawns(value: number): Localized {
  const amount = decimal(value);
  return both(`${amount.pt} ${value < 2 ? 'peão' : 'peões'}`, `${amount.en} ${amount.en === '1.0' ? 'pawn' : 'pawns'}`);
}

/** Quem está melhor, como oração: "as pretas ficam melhor (1,8 peão)". */
export function scoreText(score: Score): Localized {
  if (score.type === 'mate') {
    const { pt, en } = SIDE[score.winner];
    return score.moves === 0
      ? both(`${pt} dão xeque-mate`, `${en} delivers checkmate`)
      : both(`${pt} dão mate em ${score.moves}`, `${en} mates in ${score.moves}`);
  }
  const value = Math.abs(score.value) / 100;
  if (value < 0.3) return both('a posição fica igual', 'the position is equal');
  const { pt, en } = SIDE[score.value > 0 ? 'w' : 'b'];
  if (value >= 10) return both(`${pt} ficam com vantagem decisiva`, `${en} is completely winning`);
  const size = pawns(value);
  return both(`${pt} ficam melhor (${size.pt})`, `${en} is better (${size.en})`);
}

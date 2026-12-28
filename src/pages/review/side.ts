import type { Color, Game } from '@/types';

/** Lado do usuário na partida; null se ele não jogou (um PGN colado, por exemplo). */
export function sideOf(game: Game, username: string | null): Color | null {
  const name = username?.toLowerCase();
  if (game.white.username.toLowerCase() === name) return 'w';
  if (game.black.username.toLowerCase() === name) return 'b';
  return null;
}

import { Chess } from 'chess.js';

import captureUrl from '@/assets/sounds/capture.wav';
import castleUrl from '@/assets/sounds/castle.wav';
import checkUrl from '@/assets/sounds/check.wav';
import endUrl from '@/assets/sounds/end.wav';
import moveUrl from '@/assets/sounds/move.wav';

export type Sound = 'move' | 'capture' | 'castle' | 'check' | 'end';

const URLS: Record<Sound, string> = {
  move: moveUrl,
  capture: captureUrl,
  castle: castleUrl,
  check: checkUrl,
  end: endUrl,
};
const KEY = 'sons';
const players = new Map<Sound, HTMLAudioElement>();

const countPieces = (fen: string) => (fen.split(' ')[0]?.match(/[a-z]/gi) ?? []).length;

/** Som da mudança de uma posição para outra. Voltar lances soa como um lance comum. */
export function soundFor(
  before: string,
  after: string,
  lastMove: { from: string; to: string } | null | undefined,
): Sound {
  const [was, is] = [countPieces(before), countPieces(after)];
  if (is > was) return 'move';
  const chess = new Chess(after);
  if (chess.isCheckmate() || chess.isStalemate()) return 'end';
  if (chess.inCheck()) return 'check';
  if (is < was) return 'capture';
  const castled =
    lastMove && /^e([18])[gc]\1$/.test(lastMove.from + lastMove.to)
      ? chess.findPiece({ type: 'k', color: lastMove.to.endsWith('1') ? 'w' : 'b' })[0] ===
        lastMove.to
      : false;
  // O rei sai de e1 no roque; se já não estava lá antes, é só outra posição com o rei em g1.
  const kingWasHome =
    lastMove && new Chess(before).get(lastMove.from === 'e1' ? 'e1' : 'e8')?.type === 'k';
  return castled && kingWasHome ? 'castle' : 'move';
}

export const soundsOn = (): boolean => localStorage.getItem(KEY) !== 'nao';

export function setSoundsOn(on: boolean) {
  localStorage.setItem(KEY, on ? 'sim' : 'nao');
  if (on) playSound('move'); // confirma o volume na hora
}

export function playSound(sound: Sound) {
  if (!soundsOn()) return;
  let audio = players.get(sound);
  if (!audio) {
    audio = new Audio(URLS[sound]);
    players.set(sound, audio);
  }
  audio.currentTime = 0;
  // Antes do primeiro clique na página, o navegador recusa tocar.
  audio.play().catch(() => undefined);
}

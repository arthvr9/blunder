import { Chess } from 'chess.js';

import { t } from '@/i18n';
import type { Game, GameReview, MoveQuality, MoveReview, Score } from '@/types';

/** Símbolos padrão do PGN: $1 "!", $2 "?", $3 "!!", $4 "??", $5 "!?", $6 "?!". */
const NAG: Partial<Record<MoveQuality, string>> = {
  brilliant: '$3',
  great: '$1',
  tricky: '$5',
  inaccuracy: '$6',
  mistake: '$2',
  miss: '$2',
  blunder: '$4',
};

const MAX_LINE = 8; // lances da linha sugerida

/** Do ponto de vista das brancas, como o Lichess grava: "0.35", "#-3". */
function evalTag(score: Score): string {
  if (score.type === 'cp') return `[%eval ${(score.value / 100).toFixed(2)}]`;
  if (score.moves === 0) return ''; // já é mate: o lance termina em "#"
  return `[%eval #${score.winner === 'w' ? '' : '-'}${score.moves}]`;
}

export function clockTag(seconds: number | null): string {
  if (seconds === null) return '';
  const tenths = Math.round(seconds * 10);
  const two = (n: number) => String(n).padStart(2, '0');
  const whole = Math.floor(tenths / 10);
  const fraction = tenths % 10 ? `.${tenths % 10}` : '';
  return `[%clk ${Math.floor(whole / 3600)}:${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}${fraction}]`;
}

/** "14. Nf3 d5 15. O-O" a partir de uma FEN. */
function numbered(fen: string, sans: string[]): string {
  const fields = fen.split(' ');
  let number = Number(fields[5] ?? 1);
  let white = fields[1] === 'w';
  return sans
    .map((san, i) => {
      const label = white ? `${number}. ` : i === 0 ? `${number}... ` : '';
      if (!white) number++;
      white = !white;
      return label + san;
    })
    .join(' ');
}

function annotate(move: MoveReview): string {
  const nag = NAG[move.quality];
  // Só comenta onde há o que dizer; nos demais lances ficam avaliação e relógio.
  const text = nag ? [t(move.comment), move.tip ? t(move.tip) : ''].join(' ') : '';
  const note = [evalTag(move.scoreAfter), clockTag(move.clockSeconds), text.replace(/[{}]/g, '').trim()]
    .filter(Boolean)
    .join(' ');
  const best = move.alternatives[0];
  const lostSomething = move.winBefore > move.winAfter && best && best.uci !== move.uci;
  const line = nag && lostSomething ? best.pvSan.slice(0, MAX_LINE) : [];
  return [
    numbered(move.fenBefore, [move.san]),
    nag,
    note && `{${note}}`,
    line.length > 0 && `(${numbered(move.fenBefore, line)})`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** PGN com os cabeçalhos originais e a análise nos lances. Um lance por linha. */
export function annotatedPgn(game: Game, review: GameReview): string {
  const chess = new Chess();
  chess.loadPgn(game.pgn);
  const headers: Record<string, string> = { ...chess.getHeaders(), Result: game.result };
  headers.Annotator = 'blunder.lat';
  for (const [side, color] of [['White', 'w'], ['Black', 'b']] as const) {
    headers[`${side}Accuracy`] = review.accuracy[color].toFixed(1);
    const rating = review.rating[color];
    if (rating) headers[`${side}EstimatedElo`] = String(rating.value);
  }
  // Aspas escapadas são válidas no padrão, mas vários leitores (chess.js entre eles) não aceitam.
  const tags = Object.entries(headers).map(
    ([name, value]) => `[${name} "${value.replaceAll('"', "'").replaceAll('\\', '')}"]`,
  );
  return `${tags.join('\n')}\n\n${review.moves.map(annotate).join('\n')}\n${game.result}\n`;
}

export function pgnFileName({ white, black, endTime }: Game): string {
  const clean = (name: string) => name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '') || 'x';
  const day = new Date(endTime).toISOString().slice(0, 10);
  return `${clean(white.username)}-vs-${clean(black.username)}-${day}.pgn`;
}

/** Baixa a partida em PGN; com `review`, inclui símbolos, avaliações, comentários e melhores linhas. */
export function exportPgn(game: Game, review: GameReview | null): void {
  const text = review ? annotatedPgn(game, review) : `${game.pgn}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = pgnFileName(game);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Partida contra o coach como estado puro. A engine fica em CoachGame.tsx.
import { Chess } from 'chess.js';

import type { BoardMove } from '@/components/Board';
import type { Color, MoveReview } from '@/types';

export type PlayedMove = {
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  review: MoveReview | null; // só os lances do usuário são julgados
};

export type CoachGame = {
  startFen: string;
  userColor: Color;
  startedAt: number;
  moves: PlayedMove[];
  /** O usuário viu o aviso sobre o último lance e quis seguir assim. */
  accepted: boolean;
  resigned: boolean;
};

export type CoachAction =
  | { type: 'play'; move: BoardMove }
  // `fen` é a posição para a qual a engine calculou: resposta atrasada não casa e é ignorada.
  | { type: 'judged'; fen: string; review: MoveReview }
  | { type: 'reply'; fen: string; uci: string }
  | { type: 'accept' }
  | { type: 'undo' }
  | { type: 'resign' }
  | { type: 'resume' }
  | { type: 'restart'; startedAt: number };

export type Phase = 'user' | 'judging' | 'warning' | 'replying' | 'over';

export type Outcome = {
  winner: Color | null;
  reason: 'mate' | 'stalemate' | 'material' | 'repetition' | 'fifty' | 'resign';
};

export const otherColor = (color: Color): Color => (color === 'w' ? 'b' : 'w');

export function newGame(startFen: string, userColor: Color, startedAt: number): CoachGame {
  return { startFen, userColor, startedAt, moves: [], accepted: false, resigned: false };
}

export const currentFen = (game: CoachGame): string => game.moves.at(-1)?.fenAfter ?? game.startFen;

const moveOf = (uci: string) => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  promotion: uci[4],
});

/** Refaz a partida desde o começo: a repetição depende do histórico, não só do FEN. */
function replay(game: CoachGame): Chess {
  const chess = new Chess(game.startFen);
  for (const { uci } of game.moves) chess.move(moveOf(uci));
  return chess;
}

export function outcomeOf(game: CoachGame): Outcome | null {
  if (game.resigned) return { winner: otherColor(game.userColor), reason: 'resign' };
  const chess = replay(game);
  if (chess.isCheckmate()) return { winner: otherColor(chess.turn()), reason: 'mate' };
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'material' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'repetition' };
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty' };
  return null;
}

const isBad = (review: MoveReview) => review.quality === 'mistake' || review.quality === 'blunder';

export function phaseOf(game: CoachGame): Phase {
  if (outcomeOf(game)) return 'over';
  const last = game.moves.at(-1);
  if (last?.color === game.userColor) {
    if (!last.review) return 'judging';
    return isBad(last.review) && !game.accepted ? 'warning' : 'replying';
  }
  return new Chess(currentFen(game)).turn() === game.userColor ? 'user' : 'replying';
}

function addMove(game: CoachGame, move: { from: string; to: string; promotion?: string }): CoachGame {
  const { color, san, lan, before, after } = new Chess(currentFen(game)).move(move);
  const played = { color, san, uci: lan, fenBefore: before, fenAfter: after, review: null };
  return { ...game, moves: [...game.moves, played], accepted: false };
}

export const canUndo = (game: CoachGame): boolean =>
  game.moves.some((move) => move.color === game.userColor);

export function coachReducer(game: CoachGame, action: CoachAction): CoachGame {
  switch (action.type) {
    case 'play':
      return phaseOf(game) === 'user' ? addMove(game, action.move) : game;
    case 'judged': {
      const last = game.moves.at(-1);
      if (!last || action.fen !== last.fenAfter || phaseOf(game) !== 'judging') return game;
      return { ...game, moves: [...game.moves.slice(0, -1), { ...last, review: action.review }] };
    }
    case 'reply':
      return action.fen === currentFen(game) && phaseOf(game) === 'replying'
        ? addMove(game, moveOf(action.uci))
        : game;
    case 'accept':
      return { ...game, accepted: true };
    case 'undo': {
      // Volta até a vez do usuário, tirando também a resposta do coach.
      const index = game.moves.findLastIndex((move) => move.color === game.userColor);
      if (index < 0) return game;
      return { ...game, moves: game.moves.slice(0, index), accepted: false, resigned: false };
    }
    case 'resign':
      return phaseOf(game) === 'over' ? game : { ...game, resigned: true };
    case 'resume':
      return { ...game, resigned: false };
    case 'restart':
      return newGame(game.startFen, game.userColor, action.startedAt);
  }
}

const DRAWS: Record<Exclude<Outcome['reason'], 'mate' | 'resign'>, { title: string; text: string }> =
  {
    stalemate: {
      title: 'Empate por afogamento',
      text: 'não tem nenhum lance legal, mas o rei não está em xeque. Isso se chama afogamento e empata na hora, mesmo que o outro lado tenha muito mais peças. Quando estiver ganhando, deixe sempre uma casa livre para o rei adversário ou jogue dando xeque.',
    },
    material: {
      title: 'Empate por falta de peças',
      text: 'As peças que sobraram não bastam para dar xeque-mate. Para vencer, guarde pelo menos um peão, uma torre ou a dama.',
    },
    repetition: {
      title: 'Empate por repetição',
      text: 'A mesma posição apareceu três vezes, e isso empata a partida. Se você está melhor, mude de plano antes da terceira vez.',
    },
    fifty: {
      title: 'Empate pela regra dos 50 lances',
      text: 'Foram 50 lances de cada lado sem captura e sem mexer peão, e isso empata a partida.',
    },
  };

export function describeOutcome(
  { winner, reason }: Outcome,
  game: CoachGame,
): { title: string; text: string } {
  const won = winner === game.userColor;
  if (reason === 'resign') {
    return {
      title: 'Você desistiu',
      text: 'A vitória fica com o coach. Analise a partida para ver onde ela mudou de rumo, ou continue de onde parou.',
    };
  }
  if (reason === 'mate') {
    return won
      ? {
          title: 'Xeque-mate! Você venceu',
          text: 'O rei do coach está em xeque e não tem como escapar.',
        }
      : {
          title: 'Xeque-mate. O coach venceu',
          text: 'Seu rei está em xeque, e nenhum lance o salva: ele não pode fugir, e você não consegue bloquear nem capturar quem ataca.',
        };
  }
  const { title, text } = DRAWS[reason];
  if (reason !== 'stalemate') return { title, text };
  const stuckIsUser = new Chess(currentFen(game)).turn() === game.userColor;
  return { title, text: `${stuckIsUser ? 'Você' : 'O coach'} ${text}` };
}

/** Valida um FEN vindo da URL e devolve a versão normalizada, ou o motivo da recusa. */
export function readFen(fen: string): { fen: string } | { error: string } {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { error: 'O endereço traz uma posição que não pode ser lida.' };
  }
  const [waitingKing] = chess.findPiece({ type: 'k', color: otherColor(chess.turn()) });
  if (waitingKing && chess.isAttacked(waitingKing, chess.turn())) {
    return { error: 'Nesta posição, o lado que acabou de jogar deixou o próprio rei em xeque.' };
  }
  return { fen: chess.fen() };
}

const TERMINATION: Record<Outcome['reason'], string> = {
  mate: 'Xeque-mate',
  stalemate: 'Empate por afogamento',
  material: 'Empate por material insuficiente',
  repetition: 'Empate por repetição',
  fifty: 'Empate pela regra dos 50 lances',
  resign: 'Desistência',
};

const twoDigits = (n: number) => String(n).padStart(2, '0');

/** PGN da partida. A data é a do início, para o mesmo jogo gerar sempre o mesmo texto. */
export function gameToPgn(game: CoachGame, username: string | null): string {
  const chess = replay(game); // com posição própria, o chess.js já grava SetUp e FEN
  const outcome = outcomeOf(game);
  const user = username ?? 'Você';
  const date = new Date(game.startedAt);
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join('.');
  const [utcDay = '', utcTime = ''] = date.toISOString().split(/[T.]/);
  const headers = {
    Event: 'Treino com o coach',
    Date: day,
    White: game.userColor === 'w' ? user : 'Coach',
    Black: game.userColor === 'b' ? user : 'Coach',
    Result: !outcome
      ? '*'
      : outcome.winner === null
        ? '1/2-1/2'
        : outcome.winner === 'w'
          ? '1-0'
          : '0-1',
    UTCDate: utcDay.replaceAll('-', '.'),
    UTCTime: utcTime,
    ...(outcome ? { Termination: TERMINATION[outcome.reason] } : {}),
  };
  for (const [key, value] of Object.entries(headers)) chess.setHeader(key, value);
  return chess.pgn();
}

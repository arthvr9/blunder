// Partida contra o coach como estado puro. A engine fica em CoachGame.tsx.
import { Chess } from 'chess.js';

import type { BoardMove } from '@/components/Board';
import { clockTag } from '@/data/export';
import { both, t, type Localized } from '@/i18n';
import { isError, type Color, type MoveReview } from '@/types';

export type PlayedMove = {
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  review: MoveReview | null; // só os lances do usuário são julgados
  clock: number | null; // o que sobrou no relógio de quem jogou, em ms, já com o acréscimo
};

/** Em segundos. */
export type TimeControl = { base: number; increment: number };
/** `left` em ms. Só muda por `spend`, então uma partida salva está sempre com o relógio parado. */
export type Clock = TimeControl & { left: Record<Color, number> };

export type CoachGame = {
  startFen: string;
  userColor: Color;
  startedAt: number;
  moves: PlayedMove[];
  /** O usuário viu o aviso sobre o último lance e quis seguir assim. */
  accepted: boolean;
  resigned: boolean;
  clock: Clock | null;
  /** Abertura em treino (id em lines.ts). */
  line: string | null;
};

export type CoachAction =
  | { type: 'play'; move: BoardMove }
  // `fen` é a posição para a qual a engine calculou: resposta atrasada não casa e é ignorada.
  | { type: 'judged'; fen: string; review: MoveReview }
  | { type: 'reply'; fen: string; uci: string }
  /** Desconta o tempo de quem está na vez. Zerou, perdeu. */
  | { type: 'spend'; ms: number }
  | { type: 'accept' }
  | { type: 'undo' }
  | { type: 'resign' }
  | { type: 'resume' };

export type Phase = 'user' | 'judging' | 'warning' | 'replying' | 'over';

export type Outcome = {
  winner: Color | null;
  reason: 'mate' | 'stalemate' | 'material' | 'repetition' | 'fifty' | 'resign' | 'time';
};

export const otherColor = (color: Color): Color => (color === 'w' ? 'b' : 'w');

export function newGame(
  startFen: string,
  userColor: Color,
  startedAt: number,
  { time = null, line = null }: { time?: TimeControl | null; line?: string | null } = {},
): CoachGame {
  const full = (time?.base ?? 0) * 1000;
  return {
    startFen,
    userColor,
    startedAt,
    moves: [],
    accepted: false,
    resigned: false,
    clock: time && { ...time, left: { w: full, b: full } },
    line,
  };
}

export const currentFen = (game: CoachGame): string => game.moves.at(-1)?.fenAfter ?? game.startFen;

export const moveOf = (uci: string) => ({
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
  const turn = chess.turn();
  if (game.clock && game.clock.left[turn] <= 0) {
    return { winner: canMate(chess, otherColor(turn)) ? otherColor(turn) : null, reason: 'time' };
  }
  return null;
}

/** Rei sozinho, ou só com um bispo ou cavalo, não dá mate: aí o tempo esgotado do outro empata. */
function canMate(chess: Chess, color: Color): boolean {
  const army = chess.board().flat().filter((piece) => piece?.color === color && piece.type !== 'k');
  return army.length > 1 || army.some((piece) => piece && !'bn'.includes(piece.type));
}

export function phaseOf(game: CoachGame): Phase {
  if (outcomeOf(game)) return 'over';
  const last = game.moves.at(-1);
  if (last?.color === game.userColor) {
    if (!last.review) return 'judging';
    return isError(last.review.quality) && !game.accepted ? 'warning' : 'replying';
  }
  return new Chess(currentFen(game)).turn() === game.userColor ? 'user' : 'replying';
}

/** Quanto o coach espera (ms) antes de responder, para dar tempo de ver a avaliação do lance. */
export function pauseBeforeReply(game: CoachGame): number {
  const quality = game.moves.at(-1)?.review?.quality;
  if (!quality || game.accepted) return 0; // nada a mostrar, ou o aviso já foi lido
  return quality === 'best' || quality === 'good' || quality === 'book' ? 2000 : 3500;
}

export function addMove(game: CoachGame, move: { from: string; to: string; promotion?: string }): CoachGame {
  const { color, san, lan, before, after } = new Chess(currentFen(game)).move(move);
  const clock = game.clock && {
    ...game.clock,
    left: { ...game.clock.left, [color]: game.clock.left[color] + game.clock.increment * 1000 },
  };
  const played = {
    color,
    san,
    uci: lan,
    fenBefore: before,
    fenAfter: after,
    review: null,
    clock: clock && clock.left[color],
  };
  return { ...game, moves: [...game.moves, played], accepted: false, clock };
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
    case 'spend': {
      if (!game.clock || phaseOf(game) === 'over') return game;
      const turn = new Chess(currentFen(game)).turn();
      const left = Math.max(0, game.clock.left[turn] - action.ms);
      return { ...game, clock: { ...game.clock, left: { ...game.clock.left, [turn]: left } } };
    }
    case 'accept':
      return { ...game, accepted: true };
    case 'undo': {
      // Volta até a vez do usuário, tirando também a resposta do coach. O tempo gasto não volta.
      const index = game.moves.findLastIndex((move) => move.color === game.userColor);
      if (index < 0) return game;
      return { ...game, moves: game.moves.slice(0, index), accepted: false, resigned: false };
    }
    case 'resign':
      return phaseOf(game) === 'over' ? game : { ...game, resigned: true };
    case 'resume':
      // Quem perdeu por tempo só tem como continuar sem relógio.
      return {
        ...game,
        resigned: false,
        clock: outcomeOf({ ...game, resigned: false })?.reason === 'time' ? null : game.clock,
      };
  }
}

type OutcomeText = { title: Localized; text: Localized };

const DRAWS: Record<Exclude<Outcome['reason'], 'mate' | 'resign' | 'stalemate' | 'time'>, OutcomeText> = {
  material: {
    title: both('Empate por falta de peças', 'Draw: not enough pieces'),
    text: both(
      'O que sobrou não basta para dar mate. Para vencer, guarde pelo menos um peão, uma torre ou a dama.',
      'What’s left can’t deliver checkmate. To win, hang on to at least a pawn, a rook or your queen.',
    ),
  },
  repetition: {
    title: both('Empate por repetição', 'Draw by repetition'),
    text: both(
      'A mesma posição apareceu três vezes. Se você está melhor, mude de plano antes da terceira.',
      'The same position came up three times. If you’re ahead, change plans before the third one.',
    ),
  },
  fifty: {
    title: both('Empate pela regra dos 50 lances', 'Draw by the 50-move rule'),
    text: both(
      'Foram 50 lances de cada lado sem captura e sem mexer peão.',
      'Both sides went 50 moves without a capture or a pawn move.',
    ),
  },
};

export function describeOutcome({ winner, reason }: Outcome, game: CoachGame): OutcomeText {
  if (reason === 'resign') {
    return {
      title: both('Você desistiu', 'You resigned'),
      text: both(
        'Analise a partida para ver onde ela virou, ou continue de onde parou.',
        'Analyze the game to see where it turned, or pick it up where you left off.',
      ),
    };
  }
  if (reason === 'time') {
    if (winner === game.userColor) {
      return {
        title: both('O tempo do coach acabou. Você venceu', 'The coach ran out of time. You won'),
        text: both('Você administrou melhor o relógio.', 'You handled the clock better.'),
      };
    }
    return winner
      ? {
          title: both('Seu tempo acabou. O coach venceu', 'You ran out of time. The coach won'),
          text: both(
            'Dá para continuar desta posição sem relógio, ou analisar a partida para ver onde o tempo foi embora.',
            'You can keep playing from here without a clock, or analyze the game to see where the time went.',
          ),
        }
      : {
          title: both('Empate: o tempo acabou', 'Draw: time ran out'),
          text: both(
            'Quem ainda tinha tempo não tem peças para dar mate, então ninguém vence.',
            'The side with time left doesn’t have enough pieces to checkmate, so nobody wins.',
          ),
        };
  }
  if (reason === 'mate') {
    return winner === game.userColor
      ? {
          title: both('Xeque-mate! Você venceu', 'Checkmate! You won'),
          text: both(
            'O rei do coach está em xeque e não tem para onde ir.',
            'The coach’s king is in check with nowhere to go.',
          ),
        }
      : {
          title: both('Xeque-mate. O coach venceu', 'Checkmate. The coach won'),
          text: both(
            'Seu rei está em xeque e não pode fugir. Também não dá para bloquear nem capturar quem ataca.',
            'Your king is in check and can’t get away. You can’t block the attack or take the attacker either.',
          ),
        };
  }
  if (reason === 'stalemate') {
    const stuckIsUser = new Chess(currentFen(game)).turn() === game.userColor;
    const pt = stuckIsUser ? 'Você' : 'O coach';
    const en = stuckIsUser ? 'You have' : 'The coach has';
    return {
      title: both('Empate por afogamento', 'Draw by stalemate'),
      text: both(
        `${pt} não tem lance legal, mas o rei não está em xeque: isso empata na hora. Quando estiver ganhando, deixe uma casa livre para o rei adversário ou jogue dando xeque.`,
        `${en} no legal move, but the king isn’t in check, so it’s a draw on the spot. When you’re winning, leave the enemy king a square or keep giving checks.`,
      ),
    };
  }
  return DRAWS[reason];
}

/** Valida um FEN vindo da URL e devolve a versão normalizada, ou o motivo da recusa. */
export function readFen(fen: string): { fen: string } | { error: Localized } {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return {
      error: both('Não deu para ler a posição deste endereço.', 'Couldn’t read the position in this link.'),
    };
  }
  const [waitingKing] = chess.findPiece({ type: 'k', color: otherColor(chess.turn()) });
  if (waitingKing && chess.isAttacked(waitingKing, chess.turn())) {
    return {
      error: both(
        'Quem acabou de jogar deixou o próprio rei em xeque, e isso não vale.',
        'The side that just moved left its own king in check, and that isn’t legal.',
      ),
    };
  }
  return { fen: chess.fen() };
}

/** Em inglês, nas frases do chess.com: é o que translateTermination (src/data/pgn.ts) reconhece. */
const TERMINATION: Record<Outcome['reason'], string> = {
  mate: 'won by checkmate',
  resign: 'won by resignation',
  stalemate: 'Game drawn by stalemate',
  material: 'Game drawn by insufficient material',
  repetition: 'Game drawn by repetition',
  fifty: 'Game drawn by 50-move rule',
  time: 'won on time',
};

/** "600" ou "180+2", como o chess.com escreve. */
export const timeText = ({ base, increment }: TimeControl): string =>
  increment ? `${base}+${increment}` : String(base);

const twoDigits = (n: number) => String(n).padStart(2, '0');

/** PGN da partida. A data é a do início, para o mesmo jogo gerar sempre o mesmo texto. */
export function gameToPgn(game: CoachGame, username: string | null): string {
  const chess = new Chess(game.startFen); // com posição própria, o chess.js já grava SetUp e FEN
  for (const { uci, clock } of game.moves) {
    chess.move(moveOf(uci));
    if (game.clock && clock !== null) chess.setComment(clockTag(clock / 1000));
  }
  const outcome = outcomeOf(game);
  const user = username ?? t('Você', 'You');
  const date = new Date(game.startedAt);
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join('.');
  const [utcDay = '', utcTime = ''] = date.toISOString().split(/[T.]/);
  const players = game.userColor === 'w' ? { w: user, b: 'Coach' } : { w: 'Coach', b: user };
  const headers = {
    Event: 'Blunder coach',
    Date: day,
    White: players.w,
    Black: players.b,
    Result: !outcome
      ? '*'
      : outcome.winner === null
        ? '1/2-1/2'
        : outcome.winner === 'w'
          ? '1-0'
          : '0-1',
    UTCDate: utcDay.replaceAll('-', '.'),
    UTCTime: utcTime,
    ...(game.clock && { TimeControl: timeText(game.clock) }),
    ...(outcome ? {
          Termination: outcome.winner
            ? `${players[outcome.winner]} ${TERMINATION[outcome.reason]}`
            : outcome.reason === 'time'
              ? 'Game drawn by timeout vs insufficient material'
              : TERMINATION[outcome.reason],
        } : {}),
  };
  for (const [key, value] of Object.entries(headers)) chess.setHeader(key, value);
  return chess.pgn();
}

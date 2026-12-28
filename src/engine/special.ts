// As classes que dependem do tabuleiro, e não só da perda: brilliant, great e tricky.
import { Chess, type Move } from 'chess.js';

import type { Color, PositionEval, Score } from '@/types';

import {
  balanceAfterExchange,
  exchange,
  isCheck,
  isFork,
  lineUntil,
  materialOf,
  mateThreat,
  piecesOf,
  playLine,
  settledBalance,
  type Step,
  VALUE,
  walk,
  withTurn,
} from './board';
import { otherSide, winPercent } from './score';

export type Turn = { move: Move; before: PositionEval; after: PositionEval; previous: Move | null };

export type Special =
  /** `line` começa no próprio lance, seguido da captura que aceita a oferta. */
  | { quality: 'brilliant'; line: Step[]; score: Score }
  | { quality: 'great'; first: Score; second: { san: string; score: Score } }
  /** `line` começa no próprio lance, seguido da isca mordida. */
  | { quality: 'tricky'; line: Step[]; score: Score; safe: Move; onlySafe: boolean };

/** Buscas extras, por FEN. `missing` recebe as posições que faltaram para decidir. */
export type Probes = { known: ReadonlyMap<string, PositionEval>; missing?: Set<string> };
export const NO_PROBES: Probes = { known: new Map() };

const MAX_LOSS = 2; // "o melhor lance ou quase"
const OFFER = 1; // entrega mínima em pontos depois das trocas: peça por dois peões já é sacrifício
const HOLDS = 40; // abaixo disto a posição já é ruim: nem sacrifício correto, nem lance que segura
const DECIDED = 90; // com outra opção assim, o sacrifício era enfeite; se ele dá mate, exige mais
const DECIDED_WITH_MATE = 97;
const FREE = 2; // captura que ganha uma peça é óbvia
const ONLY_MOVE_DROP = 20; // o mesmo que separa um lance bom de um erro

/** O que a captura rende depois das trocas na mesma casa. */
const profit = (move: Move) => materialOf(move) - exchange(move.after, move.to).gain;

const isRecapture = (move: Move, previous: Move | null) => Boolean(previous?.captured && previous.to === move.to);

/** O que acontece depois de `reply`: das linhas já buscadas ou da busca extra. */
function afterReply({ after }: Turn, reply: Move, probes: Probes): { score: Score; pv: string[] } | null {
  const line = after.lines.find(({ pv }) => pv[0] === reply.lan);
  if (line) return { score: line.score, pv: line.pv };
  const probe = probes.known.get(reply.after);
  if (probe) return { score: probe.score, pv: [reply.lan, ...(probe.lines[0]?.pv ?? [])] };
  probes.missing?.add(reply.after);
  return null;
}

/** A captura que mais ganha contra as peças (não peões) de `side`, com o adversário a jogar. */
function bestOffer(fen: string, side: Color): { gain: number; capture: Move | null } {
  return piecesOf(new Chess(fen), side)
    .filter(({ type }) => VALUE[type] >= 3)
    .map(({ square }) => exchange(fen, square))
    .reduce((best, next) => (next.gain > best.gain ? next : best), { gain: 0, capture: null });
}

/** Material entregue pelo lance, já descontado o que ele capturou. */
const given = (move: Move, gain: number) => gain - materialOf(move);

/** O lance entrega mais do que precisava: outro, que não seja xeque (só adia), salvaria a peça. */
function isVoluntary(move: Move, offered: number): boolean {
  return new Chess(move.before).moves({ verbose: true }).some((other) => {
    if (isCheck(other)) return false;
    const least = given(other, bestOffer(other.after, move.color).gain);
    return least <= 0 || offered - least >= 2;
  });
}

/** A captura que aceita o sacrifício, se o lance de fato entrega uma peça. */
function findOffer({ move, after }: Turn): Move | null {
  const { gain, capture } = bestOffer(move.after, move.color);
  if (!capture || given(move, gain) < OFFER || !isVoluntary(move, given(move, gain))) return null;
  // Entre as formas de capturar, a que a engine prefere; a mais barata pode estar cravada.
  const replies = after.lines.flatMap(({ pv }) => playLine(after.fen, pv.slice(0, 1)));
  return replies.find((reply) => reply.captured && reply.to === capture.to) ?? capture;
}

function findBrilliant(turn: Turn, probes: Probes): Special | null {
  const { move, before, after, previous } = turn;
  const win = (score: Score) => winPercent(score, move.color);
  if (win(after.score) < HOLDS || new Chess(move.before).isCheck()) return null; // em xeque é defesa, não oferta
  const others = before.lines.filter(({ pv }) => pv[0] !== move.lan).map(({ score }) => score);
  const mates = after.score.type === 'mate' ? after.score.moves : null;
  const unnecessary = others.some((score) => {
    if (mates !== null && score.type === 'mate') return win(score) === 100 && score.moves <= mates + 1;
    return win(score) >= (mates === null ? DECIDED : DECIDED_WITH_MATE);
  });
  if (unnecessary) return null;
  const capture = findOffer(turn);
  // Recaptura não é sacrifício, a não ser que deixe outra peça à disposição.
  if (capture?.to === move.to && isRecapture(move, previous)) return null;
  const accepted = capture && afterReply(turn, capture, probes);
  if (!accepted || win(accepted.score) < HOLDS) return null;
  const line = walk(move.before, [move.lan, ...accepted.pv], move.color);
  // Se a captura seguinte já devolve tudo, foi troca ou contra-ataque simples, não sacrifício.
  if (line[2]?.move.captured && balanceAfterExchange(line, 2) >= 0) return null;
  // Peça que já estava à mercê: só conta se este lance era bem melhor que os outros.
  const enemy = capture.color;
  const inherited = capture.to !== move.to && exchange(withTurn(move.before, enemy).fen(), capture.to).gain > 0;
  if (inherited && win(after.score) - Math.max(0, ...others.map(win)) < 10) return null;
  return { quality: 'brilliant', line, score: accepted.score };
}

function findGreat({ move, before, previous }: Turn): Special | null {
  const [first, second] = before.lines;
  const other = second && playLine(before.fen, second.pv.slice(0, 1))[0];
  if (!other || first?.pv[0] !== move.lan) return null;
  const win = (score: Score) => winPercent(score, move.color);
  if (win(first.score) < HOLDS || win(first.score) - win(second.score) < ONLY_MOVE_DROP) return null;
  const gained = profit(move);
  // Peão de graça também é óbvio, a não ser que o ponto do lance seja um ataque duplo ou um mate.
  const deeper = first.score.type === 'mate' || isFork(walk(before.fen, first.pv, move.color));
  const winsMaterial = gained >= FREE || (gained === 1 && !deeper);
  // Tirar do lugar a peça atacada é o reflexo de todo mundo, a não ser que ela saia com xeque.
  const attacked = exchange(withTurn(move.before, otherSide(move.color)).fen(), move.from).gain > 0;
  const saves = attacked && (Boolean(move.captured) || !isCheck(move));
  const obvious =
    winsMaterial || saves || isRecapture(move, previous) || new Chess(move.before).isCheck() || move.promotion;
  return obvious ? null : { quality: 'great', first: first.score, second: { san: other.san, score: second.score } };
}

/** A isca: o que um jogador comum responderia sem calcular, a captura que mais rende ou a recaptura. */
function findBait(move: Move): Move | null {
  const board = new Chess(move.after);
  const enemy = board.turn();
  const captures = piecesOf(board, move.color)
    .filter(({ type }) => type !== 'k')
    .map(({ square }) => exchange(move.after, square))
    .sort((a, b) => b.gain - a.gain);
  if (captures[0]?.capture) return captures[0].capture;
  if (!move.captured) return null;
  return (
    board
      .attackers(move.to, enemy)
      .flatMap((from) => playLine(move.after, [`${from}${move.to}`]))
      .find((recapture) => profit(recapture) >= 0) ?? null
  );
}

/**
 * O castigo já estava à vista: mate em um ou peça atacada que caem mesmo se o adversário só passar a
 * vez. Isso é ameaça, não cilada; na cilada é a própria captura que abre a porta.
 */
function wasInSight(move: Move, line: Step[], score: Score): boolean {
  if (score.type === 'mate' && mateThreat(move.after, move.color)) return true;
  const taken = line.slice(2).find((step) => step.move.color === move.color && step.move.captured)?.move;
  return taken !== undefined && exchange(withTurn(move.after, move.color).fen(), taken.to).gain >= 2;
}

/** A mesma cilada já estava armada no lance anterior: o crédito é de quem a armou, não de cada lance seguinte. */
function wasAlreadySet(previous: Move | null, line: Step[]): boolean {
  const trap = line.slice(1, 3).map((step) => step.move);
  const earlier = previous ? playLine(previous.before, trap.map((move) => move.lan)) : [];
  return earlier.length === 2 && earlier.every((move, i) => move.san === trap[i]?.san);
}

/** Morder a isca tem castigo concreto: mate, ou o material volta com lucro ou com ataque. */
function isPunished(move: Move, line: Step[], score: Score): boolean {
  const reply = line[2]?.move;
  if (!reply || wasInSight(move, line, score)) return false;
  if (score.type === 'mate') return score.winner === move.color;
  if (reply.captured === 'q' && profit(reply) > 0) return false; // largar a dama de cara ninguém larga
  const target = Math.max(0, balanceAfterExchange(line, 1) + 2);
  const end = settledBalance(line)?.last ?? -Infinity;
  const forcing = Boolean(reply.captured) || isCheck(reply);
  return end >= target && (forcing || lineUntil(line.slice(2), target) !== null);
}

function findTricky(turn: Turn, probes: Probes): Special | null {
  const { move, after, previous } = turn;
  // Resposta quase obrigatória não é cilada de quem jogou.
  if (isRecapture(move, previous) || new Chess(move.before).isCheck()) return null;
  const [first, second] = after.lines;
  const safe = first && playLine(after.fen, first.pv.slice(0, 1))[0];
  if (!safe || !second || (first.score.type === 'mate' && first.score.winner !== move.color)) return null;
  const lost = (score: Score) => winPercent(score, move.color) - winPercent(first.score, move.color); // pelo adversário
  if (winPercent(first.score, move.color) > 100 - ONLY_MOVE_DROP) return null; // já perdeu: não há como piorar
  const bait = findBait(move);
  if (!bait || bait.lan === safe.lan) return null;
  // Se uma resposta boa é igualmente natural, quase ninguém cai.
  const obvious = after.lines
    .filter(({ score }) => lost(score) < ONLY_MOVE_DROP)
    .flatMap(({ pv }) => playLine(after.fen, pv.slice(0, 1)))
    .some((reply) => isRecapture(reply, move) || profit(reply) >= Math.max(1, profit(bait)));
  if (obvious) return null;
  const taken = afterReply(turn, bait, probes);
  if (!taken || lost(taken.score) < ONLY_MOVE_DROP) return null;
  const line = walk(move.before, [move.lan, ...taken.pv], move.color);
  if (wasAlreadySet(previous, line) || !isPunished(move, line, taken.score)) return null;
  return { quality: 'tricky', line, score: taken.score, safe, onlySafe: lost(second.score) >= ONLY_MOVE_DROP };
}

/** A classe especial do lance, por prioridade; null se for um lance comum. */
export function findSpecial(turn: Turn, probes: Probes): Special | null {
  const { move, before, after } = turn;
  if (after.lines.length === 0) return null; // o lance acabou a partida
  const loss = winPercent(before.score, move.color) - winPercent(after.score, move.color);
  if (loss > MAX_LOSS && before.lines[0]?.pv[0] !== move.lan) return null;
  if (new Chess(move.before).moves().length === 1) return null;
  return findBrilliant(turn, probes) ?? findGreat(turn) ?? findTricky(turn, probes);
}

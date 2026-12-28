import { Chess } from 'chess.js';

import type { AdvantageSpan, Color, Game, MoveReview } from '@/types';

import { drawReason, type Motif, SIDE_NAME } from './explain';
import { otherSide, winPercent } from './score';

export type JudgedMove = { review: MoveReview; motif: Motif | null };

type Phase = 'opening' | 'middlegame' | 'endgame';
const PHASE_NAME: Record<Phase, string> = {
  opening: 'na abertura (até o lance 10)',
  middlegame: 'no meio da partida',
  endgame: 'no final, com poucas peças no tabuleiro',
};

const moveNumber = (move: MoveReview) => Number(move.fenBefore.split(' ')[5]);
const label = (move: MoveReview) => `${moveNumber(move)}${move.color === 'w' ? '.' : '...'} ${move.san}`;
const lossOf = (move: MoveReview) => move.winBefore - move.winAfter;
const totalLoss = (moves: MoveReview[]) => moves.reduce((sum, move) => sum + lossOf(move), 0);
const times = (n: number) => (n === 1 ? '1 vez' : `${n} vezes`);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "8. Nd5, 12. Qe2 e mais 3" */
function examples(moves: MoveReview[]): string {
  const worst = [...moves].sort((a, b) => lossOf(b) - lossOf(a)).slice(0, 2);
  const shown = worst.sort((a, b) => a.ply - b.ply).map(label);
  const rest = moves.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} e mais ${rest}` : shown.join(' e ');
}

function phaseOf(move: MoveReview): Phase {
  const [board = ''] = move.fenBefore.split(' ');
  const worth: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
  const material = [...board.toLowerCase()].reduce((sum, char) => sum + (worth[char] ?? 0), 0);
  if (material <= 26) return 'endgame';
  return moveNumber(move) <= 10 ? 'opening' : 'middlegame';
}

const HABIT: Record<Motif, (moves: MoveReview[]) => string> = {
  stalemate: (m) =>
    `Empatou por afogamento uma partida ganha (${examples(m)}). Com vantagem grande, confira antes de cada lance se o adversário ainda terá alguma jogada; se não tiver, o lance precisa ser xeque.`,
  threwDraw: (m) =>
    `Deixou empatar uma posição melhor (${examples(m)}). Com vantagem, evite repetir a posição e troque peças com cuidado.`,
  allowedMate: (m) =>
    `Permitiu mate ${times(m.length)} (${examples(m)}). Antes de confirmar o lance, procure os xeques do adversário e veja se o seu rei tem para onde ir.`,
  missedMate: (m) =>
    `Deixou passar mate ${times(m.length)} (${examples(m)}). Quando o rei adversário estiver apertado, teste todos os seus xeques antes de qualquer outro lance.`,
  hanging: (m) =>
    `Deixou peças desprotegidas ${times(m.length)} (${examples(m)}). Antes de cada lance, veja se alguma peça sua está atacada e sem defesa.`,
  allowedFork: (m) =>
    `Permitiu ataque a duas peças ao mesmo tempo ${times(m.length)} (${examples(m)}). Fique de olho nas casas onde um cavalo ou a dama adversária alcança duas peças suas.`,
  lostMaterial: (m) =>
    `Perdeu material em sequências curtas ${times(m.length)} (${examples(m)}). Imagine a resposta mais forte do adversário e veja o que fica atacado depois dela.`,
  missedMaterial: (m) =>
    `Deixou de ganhar material ${times(m.length)} (${examples(m)}). Antes de cada lance, olhe todas as capturas possíveis e procure peças adversárias sem defesa.`,
  missedAttack: (m) =>
    `Deixou passar ataques com xeque ${times(m.length)} (${examples(m)}). Antes de um lance tranquilo, veja se algum xeque força o rei adversário a sair do lugar.`,
  exposedKing: (m) =>
    `Expôs o próprio rei ${times(m.length)} (${examples(m)}). Mantenha peões na frente dele enquanto houver damas no tabuleiro.`,
  castling: (m) => `Perdeu o direito ao roque cedo (${examples(m)}). Roque antes de mexer no rei ou nas torres.`,
  development: (m) =>
    `Moveu a mesma peça de novo na abertura com outras ainda paradas (${examples(m)}). Traga primeiro cavalos e bispos para o jogo.`,
  other: (m) =>
    `Escolheu lances que pioraram a posição aos poucos ${times(m.length)} (${examples(m)}). Compare dois lances antes de decidir e imagine a melhor resposta a cada um.`,
};

/** Uma dica por padrão, do que mais custou para o que menos custou; nunca uma por erro. */
export function gameTips(game: Game, judged: JudgedMove[], side: Color, accuracy: number): string[] {
  const own = judged.filter(({ review }) => review.color === side);
  const moves = own.map(({ review }) => review);
  const isError = (move: MoveReview) => move.quality !== 'best' && move.quality !== 'good';
  const errors = moves.filter(isError);

  const groups = new Map<Motif, MoveReview[]>();
  for (const { review, motif } of own) {
    if (motif && isError(review)) groups.set(motif, [...(groups.get(motif) ?? []), review]);
  }
  const weight = ([motif, list]: [Motif, MoveReview[]]) =>
    motif === 'stalemate' ? Infinity : motif === 'other' ? 0 : totalLoss(list);
  const habits = [...groups].sort((a, b) => weight(b) - weight(a)).map(([motif, list]) => HABIT[motif](list));

  const tips = [
    ...habits.slice(0, 2),
    clockTip(game, moves, errors),
    errors.length > 0 ? castlingTip(moves) : null,
    phaseTip(errors),
    ...habits.slice(2),
  ].filter((tip) => tip !== null);

  if (errors.length === 0) {
    const played = moves.length === 1 ? 'no único lance' : `em ${moves.length} lances`;
    tips.unshift(`Jogou bem: nenhum erro relevante ${played}, com ${Math.round(accuracy)}% de precisão.`);
  }
  if (tips.length < 2) {
    const worst = [...moves].sort((a, b) => lossOf(b) - lossOf(a))[0];
    const best = worst?.alternatives[0]?.san;
    if (worst && worst.quality !== 'best' && best) {
      tips.push(`O lance que mais custou foi ${label(worst)}. Compare com ${best} no tabuleiro.`);
    }
  }
  if (tips.length < 2 && moves.length > 0) {
    const hits = moves.filter((move) => move.quality === 'best').length;
    tips.push(`${hits} de ${moves.length} lances foram iguais ou equivalentes à escolha do computador.`);
  }
  return tips.slice(0, 4);
}

/** Relógio: erros graves no aperto de tempo ou, ao contrário, jogados sem pensar com tempo sobrando. */
function clockTip(game: Game, moves: MoveReview[], errors: MoveReview[]): string | null {
  const control = /^(\d+)(?:\+(\d+))?$/.exec(game.timeControl ?? '');
  const serious = errors.filter((move) => move.quality !== 'inaccuracy' && move.clockSeconds !== null);
  if (!control || serious.length < 2) return null;
  const base = Number(control[1]);
  const increment = Number(control[2] ?? 0);

  const low = Math.round(Math.min(60, Math.max(10, base / 10)));
  const pressed = serious.filter((move) => (move.clockSeconds ?? 0) < low);
  if (pressed.length >= 2 && pressed.length * 2 >= serious.length) {
    return `${pressed.length} dos ${serious.length} erros graves vieram com menos de ${low} segundos no relógio. Gaste menos tempo no começo para ter tempo de pensar no fim.`;
  }
  const rushed = serious.filter((move) => {
    const index = moves.indexOf(move);
    const previous = index === 0 ? base : moves[index - 1]?.clockSeconds;
    const clock = move.clockSeconds ?? 0;
    return typeof previous === 'number' && previous + increment - clock <= 3 && clock > base / 2;
  });
  if (rushed.length >= 2 && rushed.length * 2 >= serious.length) {
    return `${rushed.length} dos ${serious.length} erros graves foram jogados em até 3 segundos, com mais da metade do tempo no relógio. Use esse tempo para conferir o lance.`;
  }
  return null;
}

function castlingTip(moves: MoveReview[]): string | null {
  const late = moves.find((move) => moveNumber(move) === 15);
  if (!late || moves.some((move) => move.san.startsWith('O-O'))) return null;
  const rights = moves[0]?.fenBefore.split(' ')[2] ?? '';
  const couldCastle = late.color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const queens = late.fenBefore.split(' ')[0]?.includes(late.color === 'w' ? 'q' : 'Q');
  if (!couldCastle || !queens) return null;
  return 'O rei não rocou, e no lance 15 o adversário ainda tinha a dama. O roque leva o rei para o canto, atrás dos peões: tente fazê-lo nos primeiros 10 lances.';
}

function phaseTip(errors: MoveReview[]): string | null {
  const phases: Phase[] = ['opening', 'middlegame', 'endgame'];
  const [worst] = phases
    .map((phase) => [phase, errors.filter((move) => phaseOf(move) === phase)] as const)
    .sort(([, a], [, b]) => totalLoss(b) - totalLoss(a));
  if (!worst || worst[1].length < 3 || worst[1].length * 2 < errors.length) return null;
  return `${worst[1].length} dos ${errors.length} erros aconteceram ${PHASE_NAME[worst[0]]}. É a fase que mais vale treinar.`;
}

const TURN_PHRASE: Record<Motif, string> = {
  stalemate: 'afogaram o rei adversário',
  threwDraw: 'deixaram a posição empatar',
  allowedMate: 'permitiram uma sequência de mate',
  missedMate: 'deixaram passar um mate',
  hanging: 'deixaram uma peça desprotegida',
  allowedFork: 'permitiram um ataque a duas peças ao mesmo tempo',
  lostMaterial: 'entraram numa sequência que perde material',
  missedMaterial: 'deixaram de ganhar material',
  missedAttack: 'deixaram passar um ataque ao rei',
  exposedKing: 'expuseram o próprio rei',
  castling: 'perderam o direito ao roque',
  development: 'perderam tempo na abertura',
  other: 'pioraram a posição',
};

/** Conta como a partida se decidiu: equilíbrio, momento decisivo e desfecho. */
export function gameSummary(game: Game, judged: JudgedMove[], spans: AdvantageSpan[]): string {
  const last = judged.at(-1)?.review;
  if (!last) return '';
  const sentences: string[] = [];

  const leads = spans.filter((span) => span.side !== 'equal');
  const flips = leads.filter((span, i) => i > 0 && span.side !== leads[i - 1]?.side).length;
  const first = leads[0];
  if (!first) sentences.push('A partida ficou equilibrada do começo ao fim.');
  else if (flips >= 2) sentences.push(`Partida de altos e baixos: a vantagem trocou de lado ${times(flips)}.`);
  else {
    const start = judged[first.from - 1]?.review;
    const side = SIDE_NAME[first.side === 'b' ? 'b' : 'w'];
    if (start && start.ply > 8) sentences.push(`Jogo equilibrado até o lance ${moveNumber(start)}, quando as ${side} assumiram a vantagem.`);
    else sentences.push(`As ${side} ficaram melhor cedo.`);
  }

  const mated = last.san.endsWith('#') ? last.color : null;
  const winner = mated ?? (game.result === '1-0' ? 'w' : game.result === '0-1' ? 'b' : null);
  const decisive = winner ? decisiveMove(judged, winner) : biggestSwing(judged);
  if (decisive) {
    const { review, motif } = decisive;
    sentences.push(
      `${winner ? 'O momento decisivo' : 'A maior virada'} foi ${label(review)}: as ${SIDE_NAME[review.color]} ${TURN_PHRASE[motif ?? 'other']}.`,
    );
  }
  sentences.push(outcome(game, last, winner, Boolean(mated)));
  return sentences.join(' ');
}

/** O erro do perdedor depois do qual o vencedor nunca mais deixou de estar melhor. */
function decisiveMove(judged: JudgedMove[], winner: Color): JudgedMove | null {
  const chance = (move: MoveReview) => winPercent(move.scoreAfter, winner);
  const lastDoubt = judged.findLastIndex(({ review }) => chance(review) < 60);
  const candidate = judged[lastDoubt + 1];
  const isLoserError =
    candidate && candidate.review.color === otherSide(winner) && lossOf(candidate.review) >= 10;
  return isLoserError ? candidate : null;
}

function biggestSwing(judged: JudgedMove[]): JudgedMove | null {
  const [worst] = [...judged].sort((a, b) => lossOf(b.review) - lossOf(a.review));
  return worst && worst.review.quality !== 'best' && lossOf(worst.review) >= 15 ? worst : null;
}

function outcome(game: Game, last: MoveReview, winner: Color | null, mated: boolean): string {
  const termination = game.termination ?? '';
  if (winner) {
    const how = mated
      ? ' por xeque-mate'
      : /resign/i.test(termination)
        ? ' por desistência do adversário'
        : /time/i.test(termination)
          ? ' no tempo'
          : /abandon/i.test(termination)
            ? ' por abandono do adversário'
            : '';
    const chance = winPercent(last.scoreAfter, winner);
    const despite = chance <= 35 ? ', mesmo estando pior no tabuleiro' : '';
    return `As ${SIDE_NAME[winner]} venceram${how}${despite}.`;
  }
  if (game.result !== '1/2-1/2') return 'A partida não tem resultado registrado.';
  const chess = new Chess(last.fenAfter);
  const white = winPercent(last.scoreBefore, 'w');
  const ahead: Color | null = white >= 65 ? 'w' : white <= 35 ? 'b' : null;
  const reason = chess.isStalemate() || chess.isInsufficientMaterial()
    ? ` por ${drawReason(last.fenAfter)}`
    : /repetition/i.test(termination)
      ? ' por repetição de posição'
      : /agreement/i.test(termination)
        ? ' por acordo'
        : '';
  return capitalize(`empate${reason}${ahead ? `, com as ${SIDE_NAME[ahead]} em posição melhor` : ''}.`);
}

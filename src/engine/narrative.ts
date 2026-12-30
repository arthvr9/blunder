import { Chess } from 'chess.js';

import { both, type Localized } from '@/i18n';
import { type AdvantageSpan, type Color, type Game, isError, type Motif, type MoveReview } from '@/types';

import { drawReason } from './explain';
import { isFlawless, otherSide, winPercent } from './score';
import { join, map, phrase, type Phrase, picker, SIDE, SIDE_NAME } from './text';

export type JudgedMove = { review: MoveReview; motif: Motif | null };

type Phase = 'opening' | 'middlegame' | 'endgame';
const PHASE_NAME: Record<Phase, Localized> = {
  opening: both('na abertura (até o lance 10)', 'in the opening (up to move 10)'),
  middlegame: both('no meio da partida', 'in the middlegame'),
  endgame: both('no final, com poucas peças no tabuleiro', 'in the endgame, with few pieces left on the board'),
};

const moveNumber = (move: MoveReview) => Number(move.fenBefore.split(' ')[5]);
const label = (move: MoveReview) => `${moveNumber(move)}${move.color === 'w' ? '.' : '...'} ${move.san}`;
const lossOf = (move: MoveReview) => move.winBefore - move.winAfter;
const totalLoss = (moves: MoveReview[]) => moves.reduce((sum, move) => sum + lossOf(move), 0);
/** " 3 vezes", com o espaço; nada quando foi uma vez só, porque o exemplo já diz. */
const times = (n: number) => (n === 1 ? both('', '') : both(` ${n} vezes`, n === 2 ? ' twice' : ` ${n} times`));

/** "8. Nd5, 12. Qe2 e mais 3" */
function examples(moves: MoveReview[]): Localized {
  const worst = [...moves].sort((a, b) => lossOf(b) - lossOf(a)).slice(0, 2);
  const shown = worst.sort((a, b) => a.ply - b.ply).map(label);
  const rest = moves.length - shown.length;
  return rest > 0
    ? both(`${shown.join(', ')} e mais ${rest}`, `${shown.join(', ')} and ${rest} more`)
    : both(shown.join(' e '), shown.join(' and '));
}

function phaseOf(move: MoveReview): Phase {
  const [board = ''] = move.fenBefore.split(' ');
  const worth: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };
  const material = [...board.toLowerCase()].reduce((sum, char) => sum + (worth[char] ?? 0), 0);
  if (material <= 26) return 'endgame';
  return moveNumber(move) <= 10 ? 'opening' : 'middlegame';
}

/** `n` = quantas vezes, `m` = exemplos de lances. */
const HABIT: Record<Motif, (n: Localized, m: Localized) => Localized> = {
  stalemate: (_, m) =>
    both(
      `Empatou por afogamento uma partida ganha (${m.pt}). Com vantagem grande, confira antes de cada lance se o adversário ainda terá alguma jogada; se não tiver, o lance precisa ser xeque.`,
      `Stalemated a winning game (${m.en}). When you are far ahead, check before each move that your opponent will still have a legal move. If not, your move has to be a check.`,
    ),
  threwDraw: (_, m) =>
    both(
      `Deixou empatar uma posição melhor (${m.pt}). Com vantagem, evite repetir a posição e troque peças com cuidado.`,
      `Let a better position slip into a draw (${m.en}). When you are ahead, avoid repeating the position and be careful with trades.`,
    ),
  allowedMate: (n, m) =>
    both(
      `Permitiu mate${n.pt} (${m.pt}). Antes de confirmar o lance, procure os xeques do adversário e veja se o seu rei tem para onde ir.`,
      `Allowed mate${n.en} (${m.en}). Before you commit to a move, look for your opponent's checks and make sure your king has somewhere to go.`,
    ),
  missedMate: (n, m) =>
    both(
      `Deixou passar mate${n.pt} (${m.pt}). Quando o rei adversário estiver apertado, teste todos os seus xeques antes de qualquer outro lance.`,
      `Missed mate${n.en} (${m.en}). When the enemy king is short of squares, try all your checks before anything else.`,
    ),
  hanging: (n, m) =>
    both(
      `Deixou peças desprotegidas${n.pt} (${m.pt}). Antes de cada lance, veja se alguma peça sua está atacada e sem defesa.`,
      `Left pieces hanging${n.en} (${m.en}). Before each move, check whether any of your pieces is attacked and undefended.`,
    ),
  allowedFork: (n, m) =>
    both(
      `Permitiu ataque a duas peças ao mesmo tempo${n.pt} (${m.pt}). Fique de olho nas casas onde um cavalo ou a dama adversária alcança duas peças suas.`,
      `Allowed a double attack${n.en} (${m.en}). Keep an eye on squares where an enemy knight or queen can hit two of your pieces.`,
    ),
  lostMaterial: (n, m) =>
    both(
      `Perdeu material em sequências curtas${n.pt} (${m.pt}). Imagine a resposta mais forte do adversário e veja o que fica atacado depois dela.`,
      `Lost material in short sequences${n.en} (${m.en}). Picture your opponent's strongest reply and see what is attacked after it.`,
    ),
  missedMaterial: (n, m) =>
    both(
      `Deixou de ganhar material${n.pt} (${m.pt}). Antes de cada lance, olhe todas as capturas possíveis e procure peças adversárias sem defesa.`,
      `Passed up a chance to win material${n.en} (${m.en}). Before each move, look at every capture and search for undefended enemy pieces.`,
    ),
  missedAttack: (n, m) =>
    both(
      `Deixou passar ataques com xeque${n.pt} (${m.pt}). Antes de um lance tranquilo, veja se algum xeque força o rei adversário a sair do lugar.`,
      `Missed attacks with check${n.en} (${m.en}). Before a quiet move, see whether a check can drag the enemy king out.`,
    ),
  missedChance: (n, m) =>
    both(
      `Não aproveitou erros do adversário${n.pt} (${m.pt}). Quando ele jogar algo estranho, pare e pergunte: o que esse lance deixou de proteger?`,
      `Let the opponent off the hook${n.en} (${m.en}). When they play something odd, stop and ask what that move stopped protecting.`,
    ),
  exposedKing: (n, m) =>
    both(
      `Expôs o próprio rei${n.pt} (${m.pt}). Mantenha peões na frente dele enquanto houver damas no tabuleiro.`,
      `Exposed your own king${n.en} (${m.en}). Keep pawns in front of it while there are queens on the board.`,
    ),
  castling: (_, m) =>
    both(
      `Perdeu o direito ao roque cedo (${m.pt}). Roque antes de mexer no rei ou nas torres.`,
      `Gave up castling early (${m.en}). Castle before you move your king or rooks.`,
    ),
  development: (_, m) =>
    both(
      `Moveu a mesma peça de novo na abertura com outras ainda paradas (${m.pt}). Traga primeiro cavalos e bispos para o jogo.`,
      `Moved the same piece again in the opening while others hadn't moved yet (${m.en}). Bring your knights and bishops out first.`,
    ),
  other: (n, m) =>
    both(
      `Piorou a posição aos poucos${n.pt} (${m.pt}). Compare dois lances antes de decidir e imagine a melhor resposta a cada um.`,
      `Made the position worse bit by bit${n.en} (${m.en}). Compare two moves before deciding, and picture the best reply to each.`,
    ),
};

/** Uma dica por padrão, do que mais custou para o que menos custou; nunca uma por erro. */
export function gameTips(game: Game, judged: JudgedMove[], side: Color, accuracy: number): Localized[] {
  const own = judged.filter(({ review }) => review.color === side);
  const moves = own.map(({ review }) => review);
  const errors = moves.filter(({ quality }) => isError(quality));

  const groups = new Map<Motif, MoveReview[]>();
  for (const { review, motif } of own) {
    if (motif && isError(review.quality)) groups.set(motif, [...(groups.get(motif) ?? []), review]);
  }
  const weight = ([motif, list]: [Motif, MoveReview[]]) =>
    motif === 'stalemate' ? Infinity : motif === 'other' ? 0 : totalLoss(list);
  const habits = [...groups]
    .sort((a, b) => weight(b) - weight(a))
    .map(([motif, list]) => HABIT[motif](times(list.length), examples(list)));

  const tips = [
    ...habits.slice(0, 2),
    clockTip(game, moves, errors),
    errors.length > 0 ? castlingTip(moves) : null,
    phaseTip(errors),
    ...habits.slice(2),
  ].filter((tip) => tip !== null);

  if (errors.length === 0) {
    const percent = Math.round(accuracy);
    tips.unshift(
      moves.length === 1
        ? both(`Jogou bem: nenhum erro relevante no único lance, com ${percent}% de precisão.`, `Well played: no real mistakes in your only move, with ${percent}% accuracy.`)
        : both(
            `Jogou bem: nenhum erro relevante em ${moves.length} lances, com ${percent}% de precisão.`,
            `Well played: no real mistakes in ${moves.length} moves, with ${percent}% accuracy.`,
          ),
    );
  }
  if (tips.length < 2) {
    const worst = [...moves].sort((a, b) => lossOf(b) - lossOf(a))[0];
    const best = worst?.alternatives[0]?.san;
    if (worst && !isFlawless(worst.quality) && best) {
      tips.push(
        both(
          `O lance que mais custou foi ${label(worst)}. Compare com ${best} no tabuleiro.`,
          `The move that cost the most was ${label(worst)}. Compare it with ${best} on the board.`,
        ),
      );
    }
  }
  if (tips.length < 2 && moves.length > 0) {
    const hits = moves.filter((move) => isFlawless(move.quality)).length;
    tips.push(
      both(
        `${hits} de ${moves.length} lances foram de teoria ou tão bons quanto a escolha do computador.`,
        `${hits} of ${moves.length} moves were theory or as good as the computer's choice.`,
      ),
    );
  }
  return tips.slice(0, 4);
}

/** Relógio: erros graves no aperto de tempo ou, ao contrário, jogados sem pensar com tempo sobrando. */
function clockTip(game: Game, moves: MoveReview[], errors: MoveReview[]): Localized | null {
  const control = /^(\d+)(?:\+(\d+))?$/.exec(game.timeControl ?? '');
  const serious = errors.filter((move) => move.clockSeconds !== null);
  if (!control || serious.length < 2) return null;
  const base = Number(control[1]);
  const increment = Number(control[2] ?? 0);

  const low = Math.round(Math.min(60, Math.max(10, base / 10)));
  const pressed = serious.filter((move) => (move.clockSeconds ?? 0) < low);
  if (pressed.length >= 2 && pressed.length * 2 >= serious.length) {
    return both(
      `${pressed.length} dos ${serious.length} erros graves vieram com menos de ${low} segundos no relógio. Gaste menos tempo no começo para ter tempo de pensar no fim.`,
      `${pressed.length} of the ${serious.length} serious mistakes came with less than ${low} seconds on the clock. Spend less time early on so you can think at the end.`,
    );
  }
  const rushed = serious.filter((move) => {
    const index = moves.indexOf(move);
    const previous = index === 0 ? base : moves[index - 1]?.clockSeconds;
    const clock = move.clockSeconds ?? 0;
    return typeof previous === 'number' && previous + increment - clock <= 3 && clock > base / 2;
  });
  if (rushed.length >= 2 && rushed.length * 2 >= serious.length) {
    return both(
      `${rushed.length} dos ${serious.length} erros graves foram jogados em até 3 segundos, com mais da metade do tempo no relógio. Use esse tempo para conferir o lance.`,
      `${rushed.length} of the ${serious.length} serious mistakes were played within 3 seconds, with more than half the time left on the clock. Use that time to double-check your move.`,
    );
  }
  return null;
}

function castlingTip(moves: MoveReview[]): Localized | null {
  const late = moves.find((move) => moveNumber(move) === 15);
  if (!late || moves.some((move) => move.san.startsWith('O-O'))) return null;
  const rights = moves[0]?.fenBefore.split(' ')[2] ?? '';
  const couldCastle = late.color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const queens = late.fenBefore.split(' ')[0]?.includes(late.color === 'w' ? 'q' : 'Q');
  if (!couldCastle || !queens) return null;
  return both(
    'O rei não rocou, e no lance 15 o adversário ainda tinha a dama. O roque leva o rei para o canto, atrás dos peões: tente fazê-lo nos primeiros 10 lances.',
    'The king never castled, and by move 15 the opponent still had a queen. Castling puts the king in the corner behind its pawns, so try to do it in the first 10 moves.',
  );
}

function phaseTip(errors: MoveReview[]): Localized | null {
  const phases: Phase[] = ['opening', 'middlegame', 'endgame'];
  const [worst] = phases
    .map((phase) => [phase, errors.filter((move) => phaseOf(move) === phase)] as const)
    .sort(([, a], [, b]) => totalLoss(b) - totalLoss(a));
  if (!worst || worst[1].length < 3 || worst[1].length * 2 < errors.length) return null;
  const [phase, list] = worst;
  return both(
    `${list.length} dos ${errors.length} erros aconteceram ${PHASE_NAME[phase].pt}. É a fase que mais vale treinar.`,
    `${list.length} of the ${errors.length} mistakes happened ${PHASE_NAME[phase].en}. That's the phase most worth practicing.`,
  );
}

/** Completa "as brancas …" / "White …". */
const TURN_PHRASE: Record<Motif, Localized> = {
  stalemate: both('afogaram o rei adversário', 'stalemated the enemy king'),
  threwDraw: both('deixaram a posição empatar', 'let the position become a draw'),
  allowedMate: both('permitiram uma sequência de mate', 'allowed a mating sequence'),
  missedMate: both('deixaram passar um mate', 'missed a mate'),
  hanging: both('deixaram uma peça desprotegida', 'left a piece hanging'),
  allowedFork: both('permitiram um ataque a duas peças ao mesmo tempo', 'allowed a double attack'),
  lostMaterial: both('entraram numa sequência que perde material', 'walked into a sequence that loses material'),
  missedMaterial: both('deixaram de ganhar material', 'passed up a chance to win material'),
  missedAttack: both('deixaram passar um ataque ao rei', 'missed an attack on the king'),
  missedChance: both('não aproveitaram um erro do adversário', "didn't punish the opponent's mistake"),
  exposedKing: both('expuseram o próprio rei', 'exposed their own king'),
  castling: both('perderam o direito ao roque', 'lost the right to castle'),
  development: both('perderam tempo na abertura', 'lost time in the opening'),
  other: both('pioraram a posição', 'let the position get worse'),
};

const capitalized = (text: Localized) => map(text, (value) => value.charAt(0).toUpperCase() + value.slice(1));

/** Conta como a partida se decidiu: equilíbrio, momento decisivo e desfecho. */
export function gameSummary(game: Game, judged: JudgedMove[], spans: AdvantageSpan[]): Localized {
  const last = judged.at(-1)?.review;
  if (!last) return both('', '');
  const pick = picker(judged.length); // partidas diferentes abrem com frases diferentes
  const sentences: Localized[] = [pick(balance(judged, spans))];

  const mated = last.san.endsWith('#') ? last.color : null;
  const winner = mated ?? (game.result === '1-0' ? 'w' : game.result === '0-1' ? 'b' : null);
  const decisive = winner ? decisiveMove(judged, winner) : biggestSwing(judged);
  if (decisive) {
    const { review, motif } = decisive;
    const side = SIDE[review.color];
    const turn = TURN_PHRASE[motif ?? 'other'];
    const move = label(review);
    sentences.push(
      pick(
        winner
          ? phrase(
              'decisive',
              both(`O momento decisivo foi ${move}: ${side.pt} ${turn.pt}.`, `The decisive moment was ${move}: ${side.en} ${turn.en}.`),
              both(`A partida virou de vez em ${move}, quando ${side.pt} ${turn.pt}.`, `The game turned for good on ${move}, when ${side.en} ${turn.en}.`),
            )
          : phrase(
              'swing',
              both(`A maior virada foi ${move}: ${side.pt} ${turn.pt}.`, `The biggest swing was ${move}: ${side.en} ${turn.en}.`),
            ),
      ),
    );
  }
  sentences.push(outcome(game, last, winner, Boolean(mated)));
  return join(...sentences);
}

function balance(judged: JudgedMove[], spans: AdvantageSpan[]): Phrase {
  const leads = spans.filter((span) => span.side !== 'equal');
  const flips = leads.filter((span, i) => i > 0 && span.side !== leads[i - 1]?.side).length;
  const first = leads[0];
  if (!first) {
    return phrase(
      'even',
      both('A partida ficou equilibrada do começo ao fim.', 'The game stayed level from start to finish.'),
      both('Ninguém chegou a ter vantagem clara.', 'Neither side ever had a clear advantage.'),
    );
  }
  if (flips >= 2) {
    const count = times(flips);
    return phrase(
      'flips',
      both(`Partida de altos e baixos: a vantagem trocou de lado ${count.pt}.`, `A game of ups and downs: the advantage changed hands ${count.en}.`),
      both(`A vantagem mudou de mãos ${count.pt}.`, `The lead changed hands ${count.en}.`),
    );
  }
  const start = judged[first.from - 1]?.review;
  const side = SIDE[first.side === 'b' ? 'b' : 'w'];
  if (start && start.ply > 8) {
    const n = moveNumber(start);
    return phrase(
      'later',
      both(`Jogo equilibrado até o lance ${n}, quando ${side.pt} assumiram a vantagem.`, `The game was level until move ${n}, when ${side.en} took the lead.`),
      both(`No lance ${n}, ${side.pt} saíram na frente.`, `On move ${n}, ${side.en} pulled ahead.`),
    );
  }
  return phrase(
    'early',
    capitalized(both(`${side.pt} ficaram melhor cedo.`, `${side.en} got the better position early.`)),
    capitalized(both(`${side.pt} tomaram a frente logo nos primeiros lances.`, `${side.en} took the lead in the first few moves.`)),
  );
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
  return worst && !isFlawless(worst.review.quality) && lossOf(worst.review) >= 15 ? worst : null;
}

const NOTHING = both('', '');

function outcome(game: Game, last: MoveReview, winner: Color | null, mated: boolean): Localized {
  // Partidas salvas antes dos dois idiomas têm o texto em português nos dois lados.
  const ending = game.termination?.en ?? '';
  if (winner) {
    const how = mated
      ? both(' por xeque-mate', ' by checkmate')
      : /resign|desist/i.test(ending)
        ? both(' por desistência do adversário', ' by resignation')
        : /time|tempo/i.test(ending)
          ? both(' no tempo', ' on time')
          : /abandon/i.test(ending)
            ? both(' por abandono do adversário', ' by abandonment')
            : NOTHING;
    const chance = winPercent(last.scoreAfter, winner);
    const despite =
      chance <= 35 ? both(', mesmo estando pior no tabuleiro', ', despite being worse on the board') : NOTHING;
    const side = SIDE[winner];
    return capitalized(both(`${side.pt} venceram${how.pt}${despite.pt}.`, `${side.en} won${how.en}${despite.en}.`));
  }
  if (game.result !== '1/2-1/2') {
    return both('A partida não tem resultado registrado.', 'The game has no recorded result.');
  }
  const chess = new Chess(last.fenAfter);
  const white = winPercent(last.scoreBefore, 'w');
  const ahead: Color | null = white >= 65 ? 'w' : white <= 35 ? 'b' : null;
  const onBoard = chess.isStalemate() || chess.isInsufficientMaterial() ? drawReason(last.fenAfter) : null;
  const reason = onBoard
    ? both(` por ${onBoard.pt}`, ` by ${onBoard.en}`)
    : /repeti/i.test(ending)
      ? both(' por repetição de posição', ' by repetition')
      : /agreement|acordo/i.test(ending)
        ? both(' por acordo', ' by agreement')
        : NOTHING;
  const better = ahead
    ? both(`, com as ${SIDE_NAME[ahead].pt} em posição melhor`, `, with ${SIDE_NAME[ahead].en} in the better position`)
    : NOTHING;
  return both(`Empate${reason.pt}${better.pt}.`, `Draw${reason.en}${better.en}.`);
}

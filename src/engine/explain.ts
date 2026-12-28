import { Chess, type Move, type Square } from 'chess.js';

import { both, type Localized } from '@/i18n';
import type { Color, MoveQuality, PositionEval, Score } from '@/types';

import {
  type Balance,
  balanceAfterExchange,
  HOME,
  isCastling,
  isCheck,
  isFork,
  lineUntil,
  mateThreat,
  piecesOf,
  playLine,
  sanLine,
  settledBalance,
  type Step,
  threats,
  VALUE,
  walk,
} from './board';
import type { Opening } from './openings';
import { otherSide, winPercent } from './score';
import type { Special } from './special';
import {
  join,
  listOf,
  pawns,
  phrase,
  type Phrase,
  type Pick,
  PIECE,
  pieceOn,
  scoreText,
  sentence,
  SIDE_NAME,
} from './text';

export type Motif =
  | 'stalemate'
  | 'threwDraw'
  | 'allowedMate'
  | 'missedMate'
  | 'hanging'
  | 'allowedFork'
  | 'lostMaterial'
  | 'missedMaterial'
  | 'missedAttack'
  | 'missedChance'
  | 'exposedKing'
  | 'castling'
  | 'development'
  | 'other';

type Problem = { motif: Motif; text: Phrase; tip: Phrase };

const FORK_TIP = phrase(
  'tip-fork',
  both(
    'Procure casas de onde uma única peça adversária ataca duas suas. Cuidado extra com cavalos, peões avançando e com o rei.',
    'Look for squares where one enemy piece can attack two of yours. Watch out for knights, advancing pawns, and checks.',
  ),
  both(
    'Olhe para onde o cavalo e a dama adversários podem pular: alguma dessas casas alcança duas peças suas?',
    'Check where the enemy knights and queen can land. Does any of those squares hit two of your pieces?',
  ),
);
const THINK_TIP = phrase(
  'tip-think',
  both(
    'Escolha dois lances possíveis e, para cada um, imagine a resposta mais incômoda do adversário. Só então decida.',
    'Pick two candidate moves and picture the most annoying reply to each one. Then decide.',
  ),
  both(
    'Antes de jogar, pergunte o que o adversário quer fazer no próximo lance. O seu lance atrapalha esse plano?',
    'Before you move, ask what your opponent wants to do next. Does your move get in the way?',
  ),
  both(
    'Quando nada parece urgente, procure a sua peça mais parada e pense numa casa melhor para ela.',
    'When nothing looks urgent, find your least active piece and look for a better square for it.',
  ),
);

/** "Qxe4+, que captura o peão em e4 e ataca a torre em h1" */
function describeAttack(move: Move, targets: ReturnType<typeof threats>): Localized {
  const names = listOf(targets.map(({ type, square }) => pieceOn(type, square)));
  const prey = move.captured ? pieceOn(move.captured, move.to) : null;
  if (targets.length === 1 && targets[0]?.type === 'k') {
    return prey
      ? both(`${move.san}, que captura ${prey.pt} com xeque`, `${move.san}, which takes ${prey.en} with check`)
      : both(`${move.san}, com xeque`, `${move.san}, with check`);
  }
  const attack = describeTargets(targets.length, names);
  return prey
    ? both(`${move.san}, que captura ${prey.pt} e ${attack.pt}`, `${move.san}, which takes ${prey.en} and ${attack.en}`)
    : both(`${move.san}, que ${attack.pt}`, `${move.san}, which ${attack.en}`);
}

const describeTargets = (count: number, names: Localized): Localized =>
  count > 1
    ? both(`ataca ao mesmo tempo ${names.pt}`, `attacks ${names.en} at the same time`)
    : both(`ataca ${names.pt}`, `attacks ${names.en}`);

/**
 * Peça que a melhor resposta captura de fato. O prejuízo precisa estar confirmado pelo saldo da linha
 * ou, em lance ruim, pela própria troca: na pior hipótese o adversário perde a peça que capturou.
 */
function findHanging(played: Step[], balance: Balance | null, baseline: number, isBad: boolean): Problem | null {
  const own = played[0]?.move;
  const reply = played[1]?.move;
  if (!own || !reply?.captured || reply.isEnPassant()) return null;
  const undefended = new Chess(own.after).attackers(reply.to, own.color).length === 0;
  const loss = balance ? Math.min(-balance.first, -balance.last) : 0;
  const minimum = reply.captured === 'p' ? 1 : 2;
  // A perda precisa acontecer nesta casa: trocar damas aqui e perder um cavalo depois é outro motivo.
  const start = reply.to === own.to ? 0 : (played[0]?.balance ?? 0);
  const local = start - balanceAfterExchange(played, 1);
  const confirmed = loss >= minimum && local >= minimum && loss > Math.max(0, -baseline);
  const trade =
    VALUE[reply.captured] - (undefended ? 0 : VALUE[reply.piece]) - (own.captured ? VALUE[own.captured] : 0);
  if (!confirmed && !(isBad && trade >= 2)) return null;

  const name = PIECE[reply.captured];
  const piece = pieceOn(reply.captured, reply.to);
  const Piece = { pt: capitalize(piece.pt), en: capitalize(piece.en) };
  const cheaper = reply.piece !== 'k' && VALUE[reply.piece] < VALUE[reply.captured];
  const { san } = reply;
  const taken = !confirmed
    ? both(`${san} captura`, `${san} takes it`)
    : undefended && loss >= VALUE[reply.captured]
      ? both(`${san} captura de graça`, `${san} wins it for free`)
      : both(`${san} captura e sai no lucro`, `${san} takes it and comes out ahead`);
  const state = undefended
    ? both('sem defesa', 'undefended')
    : cheaper
      ? both('na mira de uma peça que vale menos', 'within reach of a less valuable piece')
      : both('com pouca defesa', 'without enough protection');

  const others = threats(reply);
  const also = listOf(others.map(({ type, square }) => pieceOn(type, square)));
  const extra =
    others.length > 1
      ? both(` E ainda ataca ao mesmo tempo ${also.pt}.`, ` It also hits ${also.en} at the same time.`)
      : others[0] && others[0].type !== 'k'
        ? both(` E ainda ataca ${also.pt}.`, ` It also attacks ${also.en}.`)
        : both('', '');
  const pt = `${taken.pt}.${extra.pt}`;
  const en = `${taken.en}.${extra.en}`;

  if (reply.to === own.to) {
    return {
      motif: 'hanging',
      text: phrase(
        'hanging-moved',
        both(`Coloca ${piece.pt} ${state.pt}: ${pt}`, `Puts ${name.en} on ${reply.to} ${state.en}: ${en}`),
        both(
          `A casa ${reply.to} não era segura para ${name.pt}: ${pt}`,
          `${reply.to} wasn't a safe square for ${name.en}: ${en}`,
        ),
        both(
          `${capitalize(name.pt)} chega em ${reply.to} ${state.pt}, e ${pt}`,
          `${capitalize(name.en)} lands on ${reply.to} ${state.en}, and ${en}`,
        ),
      ),
      tip: phrase(
        'tip-moved',
        both(
          'Antes de soltar a peça, olhe a casa de destino: quem do adversário pode capturar ali? Você consegue recapturar sem prejuízo?',
          'Before you let go of the piece, look at the square it is going to. Who can take it there? Can you take back without losing out?',
        ),
        both(
          'Escolheu a casa? Conte quantas peças adversárias chegam nela e quantas suas a defendem.',
          'Once you pick a square, count how many enemy pieces reach it and how many of yours defend it.',
        ),
      ),
    };
  }
  if (new Chess(own.before).attackers(reply.to, reply.color).includes(reply.from)) {
    return {
      motif: 'hanging',
      text: phrase(
        'hanging-ignored',
        both(
          `Não cuida da ameaça: ${piece.pt} fica ${state.pt}, e ${pt}`,
          `Ignores the threat: ${piece.en} stays ${state.en}, and ${en}`,
        ),
        both(
          `${Piece.pt} já estava sob ataque, e o lance não resolve isso: ${pt}`,
          `${Piece.en} was already under attack, and this move does nothing about it: ${en}`,
        ),
        both(
          `Esquece ${piece.pt}, que estava sob ataque: ${pt}`,
          `Forgets about ${piece.en}, which was under attack: ${en}`,
        ),
      ),
      tip: phrase(
        'tip-ignored',
        both(
          'Antes de jogar, veja se alguma peça sua está atacada e sem defesa. Se estiver, resolva isso primeiro.',
          'Before you move, check whether any of your pieces is attacked and undefended. If so, deal with that first.',
        ),
        both(
          'Comece cada jogada pelo último lance do adversário: o que ele passou a atacar?',
          "Start every turn with your opponent's last move: what does it attack now?",
        ),
      ),
    };
  }
  return {
    motif: 'hanging',
    text: phrase(
      'hanging-unguarded',
      both(`Deixa ${piece.pt} ${state.pt}: ${pt}`, `Leaves ${piece.en} ${state.en}: ${en}`),
      both(
        `Depois deste lance, ${piece.pt} fica ${state.pt}: ${pt}`,
        `After this move, ${piece.en} is ${state.en}: ${en}`,
      ),
    ),
    tip: phrase(
      'tip-unguarded',
      both(
        'Antes de mover, pergunte o que aquela peça estava protegendo ou bloqueando. Depois do lance, alguma peça sua fica exposta?',
        'Before you move a piece, ask what it was protecting or blocking. Does anything of yours end up exposed?',
      ),
      both(
        'Toda peça que sai deixa alguma coisa para trás. Confira o que ela defendia antes de tirá-la do lugar.',
        'Every piece that moves leaves something behind. Check what it was defending before you move it.',
      ),
    ),
  };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function findProblem(move: Move, before: PositionEval, after: PositionEval, isBad: boolean): Problem | null {
  const me = move.color;
  const enemy = otherSide(me);
  const best = walk(before.fen, before.lines[0]?.pv ?? [], me);
  const played = walk(before.fen, [move.lan, ...(after.lines[0]?.pv ?? [])], me);
  const target = best[0]?.move;
  const reply = played[1]?.move;

  if (after.lines.length === 0) {
    if (winPercent(before.score, me) < 65) return null;
    if (new Chess(move.after).isStalemate()) {
      return {
        motif: 'stalemate',
        text: phrase(
          'stalemate',
          both(
            'Afogamento: o rei adversário não está em xeque, mas não sobrou nenhum lance legal. A partida empata na hora, e a posição estava ganha.',
            "Stalemate: the enemy king isn't in check, but there are no legal moves left. The game is a draw on the spot, and this position was winning.",
          ),
        ),
        tip: phrase(
          'tip-stalemate',
          both(
            'Quando estiver ganhando, antes de cada lance confira se o adversário ainda terá alguma jogada. Se não tiver, o seu lance precisa ser xeque.',
            'When you are winning, check before each move that your opponent will still have something to play. If not, your move has to be a check.',
          ),
        ),
      };
    }
    const reason = drawReason(move.after);
    return {
      motif: 'threwDraw',
      text: phrase(
        'threw-draw',
        both(
          `Empata por ${reason.pt} uma posição que estava melhor.`,
          `Turns a better position into a draw by ${reason.en}.`,
        ),
      ),
      tip: phrase(
        'tip-draw',
        both(
          'Com vantagem, não repita a mesma posição três vezes e não troque suas últimas peças sem necessidade.',
          "When you are ahead, don't repeat the same position three times, and don't trade off your last pieces without a reason.",
        ),
      ),
    };
  }
  if (after.score.type === 'mate' && after.score.winner === enemy) {
    if (!isBad || (before.score.type === 'mate' && before.score.winner === enemy)) return null;
    const { moves } = after.score;
    const san = reply?.san ?? '';
    return {
      motif: 'allowedMate',
      text:
        moves === 1
          ? phrase(
              'allowed-mate-now',
              both(`Permite xeque-mate já na resposta: ${san}.`, `Allows checkmate right away: ${san}.`),
              both(`Depois deste lance, ${san} é xeque-mate.`, `After this move, ${san} is checkmate.`),
            )
          : phrase(
              'allowed-mate',
              both(
                `Permite xeque-mate em ${moves} lances, começando com ${san}.`,
                `Allows checkmate in ${moves}, starting with ${san}.`,
              ),
              both(
                `O rei fica sem saída: ${san} começa um mate em ${moves}.`,
                `The king has no way out: ${san} starts a mate in ${moves}.`,
              ),
            ),
      tip:
        reply && isCheck(reply)
          ? phrase(
              'tip-checks',
              both(
                'Antes de confirmar o lance, procure todos os xeques que o adversário poderá dar. Seu rei tem para onde fugir em cada um?',
                'Before you commit, look for every check your opponent will have. Does your king have an escape from each one?',
              ),
            )
          : phrase(
              'tip-king',
              both(
                'Antes de confirmar o lance, veja quais peças adversárias apontam para o seu rei e quantas casas de fuga ele tem.',
                'Before you commit, see which enemy pieces point at your king and how many escape squares it has.',
              ),
            ),
    };
  }
  if (before.score.type === 'mate' && before.score.winner === me && after.score.type === 'cp' && target) {
    const { moves } = before.score;
    return {
      motif: 'missedMate',
      text:
        moves === 1
          ? phrase(
              'missed-mate-now',
              both(
                `Deixou passar xeque-mate em um lance: ${target.san}.`,
                `Missed checkmate in one: ${target.san}.`,
              ),
              both(`${target.san} era xeque-mate na hora.`, `${target.san} was checkmate on the spot.`),
            )
          : phrase(
              'missed-mate',
              both(
                `Deixou passar xeque-mate em ${moves} lances, começando com ${target.san}.`,
                `Missed a checkmate in ${moves}, starting with ${target.san}.`,
              ),
              both(
                `Havia um mate forçado em ${moves} aqui, e o primeiro lance era ${target.san}.`,
                `There was a forced mate in ${moves} here, and the first move was ${target.san}.`,
              ),
            ),
      tip: isCheck(target)
        ? phrase(
            'tip-own-checks',
            both(
              'Antes de cada lance, procure todos os seus xeques e veja se o rei adversário consegue escapar. Um deles levava ao mate.',
              'Before each move, look at all your checks and see whether the enemy king can get away. One of them led to mate.',
            ),
          )
        : phrase(
            'tip-quiet-mate',
            both(
              'Quando o rei adversário tem poucas casas, procure um lance que tire a última saída dele. O mate não começava com xeque.',
              "When the enemy king has few squares, look for a move that takes away the last one. This mate didn't start with a check.",
            ),
          ),
    };
  }

  const playedBalance = settledBalance(played);
  const baseline = settledBalance(best)?.last ?? 0;
  const loss = Math.max(0, -(playedBalance?.last ?? 0));
  const lost = findLoss(played, playedBalance, baseline, isBad);
  // Sem ponto quieto na linha jogada, só afirma o ganho perdido se ele superar o melhor momento dela.
  const reached = playedBalance?.last ?? Math.max(...played.map((step) => step.balance));
  const missed = findMissedGain(best, baseline, reached);
  // Entre "perdeu" e "deixou de ganhar", conta o que valia mais.
  const material = baseline > loss ? (missed ?? lost) : (lost ?? missed);
  const concrete = material ?? findExposedKing(move, reply);
  // Em lance com perda pequena, só motivos concretos: nada de implicância com detalhe.
  if (concrete || !isBad) return concrete;
  return (
    findMissedAttack(best) ??
    describeThreat(reply) ??
    findOpeningProblem(move) ??
    findLostPawn(played, playedBalance, baseline) ??
    describeReply(reply, after.lines[0]?.pv.slice(1) ?? [], move) ??
    describeSwing(before.score, after.score, me)
  );
}

function findLoss(played: Step[], balance: Balance | null, baseline: number, isBad: boolean): Problem | null {
  const result = balance?.last ?? 0;
  const losesMaterial = result <= -2 && result <= baseline - 2;
  const fork = played[1]?.move;
  if (losesMaterial && fork && isFork(played.slice(1))) {
    const attack = describeAttack(fork, threats(fork));
    return {
      motif: 'allowedFork',
      text: phrase(
        'allowed-fork',
        both(`Permite ${attack.pt}. Não dá para salvar tudo.`, `Allows ${attack.en}. There's no way to save everything.`),
        both(`Abre a porta para ${attack.pt}.`, `Opens the door to ${attack.en}.`),
      ),
      tip: FORK_TIP,
    };
  }
  const hanging = findHanging(played, balance, baseline, isBad);
  const line = losesMaterial ? lineUntil(played.slice(1), result) : null;
  if (hanging || !line) return hanging;
  const final = line.at(-1)?.move;
  const victim = final?.captured && final.color === played[1]?.move.color && VALUE[final.captured] === -result;
  const sans = sanLine(line);
  const piece = victim && final.captured ? pieceOn(final.captured, final.to) : null;
  return {
    motif: 'lostMaterial',
    text: piece
      ? phrase(
          'lost-piece',
          both(`Perde ${piece.pt}: ${sans}.`, `Loses ${piece.en}: ${sans}.`),
          both(`${capitalize(piece.pt)} acaba caindo: ${sans}.`, `${capitalize(piece.en)} ends up falling: ${sans}.`),
        )
      : phrase(
          'lost-material',
          both(
            `Perde material em poucos lances: ${sans}. O prejuízo chega a ${-result} pontos (peão vale 1, cavalo e bispo 3, torre 5, dama 9).`,
            `Loses material within a few moves: ${sans}. The damage adds up to ${-result} points (pawn 1, knight and bishop 3, rook 5, queen 9).`,
          ),
          both(
            `A conta chega logo: ${sans}, e lá se vão ${-result} pontos de material.`,
            `The bill comes quickly: ${sans}, and ${-result} points of material are gone.`,
          ),
        ),
    tip: phrase(
      'tip-sequence',
      both(
        'A perda não vem na primeira resposta. Imagine o lance mais forte do adversário e, depois dele, veja o que fica atacado.',
        "The loss doesn't come with the first reply. Picture your opponent's strongest move, then see what is attacked after it.",
      ),
      both(
        'Ao calcular uma troca, vá até a última captura. É no fim da sequência que se vê quem ficou com mais.',
        'When you calculate an exchange, go all the way to the last capture. Only then can you see who came out ahead.',
      ),
    ),
  };
}

/** Um peão a menos no fim da linha, sem nada mais grave para apontar. */
function findLostPawn(played: Step[], balance: Balance | null, baseline: number): Problem | null {
  const line = balance?.last === -1 && baseline >= 0 ? lineUntil(played.slice(1), -1) : null;
  if (!line) return null;
  const sans = sanLine(line);
  return {
    motif: 'lostMaterial',
    text: phrase(
      'lost-pawn',
      both(`Custa um peão: ${sans}.`, `Costs a pawn: ${sans}.`),
      both(`Um peão vai embora depois de ${sans}.`, `A pawn goes after ${sans}.`),
    ),
    tip: phrase(
      'tip-pawn',
      both(
        'Peões também contam. Antes de mover, veja quais dos seus estão atacados e quem os defende.',
        'Pawns count too. Before you move, see which of yours are attacked and who is defending them.',
      ),
    ),
  };
}

function findMissedGain(best: Step[], gain: number, reached: number): Problem | null {
  const target = best[0]?.move;
  if (!target || gain < reached + 1 || gain < 1) return null;
  const { san } = target;
  const isFree =
    Boolean(target.captured) &&
    !target.isEnPassant() &&
    new Chess(target.before).attackers(target.to, otherSide(target.color)).length === 0;
  // Um ponto só (um peão) já conta quando era de graça; nos demais casos, o ganho precisa ser claro.
  if (!isFree && (gain < 2 || gain < reached + 2)) return null;
  if (isFork(best)) {
    const attack = describeAttack(target, threats(target));
    return {
      motif: 'missedMaterial',
      text: phrase(
        'missed-fork',
        both(`Deixou passar ${attack.pt}.`, `Missed ${attack.en}.`),
        both(`Havia um ataque duplo: ${attack.pt}.`, `There was a double attack: ${attack.en}.`),
      ),
      tip: phrase(
        'tip-own-fork',
        both(
          'Procure um lance que ataque duas peças ao mesmo tempo: o adversário só consegue salvar uma.',
          'Look for a move that attacks two pieces at once. Your opponent can only save one.',
        ),
      ),
    };
  }
  // Peça defendida por preço igual ou menor só cai por causa do que vem depois: aí mostra a sequência.
  if (target.captured && !target.isEnPassant() && (isFree || VALUE[target.piece] < VALUE[target.captured])) {
    const piece = pieceOn(target.captured, target.to);
    return {
      motif: 'missedMaterial',
      text: isFree
        ? phrase(
            'missed-free',
            both(
              `Deixou de capturar ${piece.pt}, que estava sem defesa: ${san}.`,
              `Missed a free capture: ${san} takes ${piece.en}, which had no defender.`,
            ),
            both(
              `${capitalize(piece.pt)} estava de graça: bastava ${san}.`,
              `${capitalize(piece.en)} was there for the taking with ${san}.`,
            ),
            both(
              `Ninguém defendia ${piece.pt}, e ${san} ganhava material.`,
              `Nobody was defending ${piece.en}, and ${san} simply won it.`,
            ),
          )
        : phrase(
            'missed-capture',
            both(`Deixou de capturar ${piece.pt}: ${san}.`, `Missed the capture of ${piece.en}: ${san}.`),
            both(
              `Dava para ganhar material com ${san}, capturando ${piece.pt}.`,
              `${san} would have won material by taking ${piece.en}.`,
            ),
          ),
      tip: isFree
        ? phrase(
            'tip-free',
            both(
              'Antes de cada lance, procure peças adversárias sem defesa que você possa capturar de graça.',
              'Before each move, look for undefended enemy pieces you can take for free.',
            ),
            both(
              'Olhe peça por peça do adversário e pergunte: quem está defendendo esta aqui?',
              "Go through your opponent's pieces one by one and ask: who is defending this one?",
            ),
          )
        : phrase(
            'tip-capture',
            both(
              'Antes de cada lance, olhe todas as suas capturas e conte se a troca dá lucro.',
              'Before each move, look at all your captures and count whether the trade pays off.',
            ),
          ),
    };
  }
  const line = lineUntil(best, gain);
  if (!line) return null;
  const sans = line.length > 1 ? `: ${sanLine(line)}` : '';
  return {
    motif: 'missedMaterial',
    text: phrase(
      'missed-sequence',
      both(`Deixou passar ${san}, que ganha material${sans}.`, `Missed ${san}, which wins material${sans}.`),
      both(`${san} ganhava material${sans}.`, `${san} was winning material${sans}.`),
    ),
    tip: target.captured
      ? phrase(
          'tip-odd-capture',
          both(
            'Uma captura que parece ruim pode funcionar: depois dela, procure xeques e novas capturas antes de descartar.',
            'A capture that looks bad can still work. Look for checks and further captures after it before you rule it out.',
          ),
        )
      : phrase(
          'tip-threat',
          both(
            'Além das capturas diretas, procure lances que criem uma ameaça difícil de defender.',
            'Besides direct captures, look for moves that create a threat that is hard to meet.',
          ),
        ),
  };
}

/** Sem prejuízo material confirmado: aponta só o que a resposta mais forte ataca no tabuleiro. */
function describeThreat(reply: Move | undefined): Problem | null {
  const targets = reply ? threats(reply) : [];
  if (!reply || targets.length === 0) return null;
  const attack = describeAttack(reply, targets);
  const double = targets.length > 1;
  return {
    motif: double ? 'allowedFork' : 'other',
    text: phrase(
      'allowed-threat',
      both(`Permite ${attack.pt}.`, `Allows ${attack.en}.`),
      both(`A resposta incômoda é ${attack.pt}.`, `The annoying reply is ${attack.en}.`),
      both(`Dá ao adversário ${attack.pt}.`, `Gives the opponent ${attack.en}.`),
    ),
    tip: double ? FORK_TIP : THINK_TIP,
  };
}

/** O melhor lance obrigava o rei adversário a sair do lugar e perder o roque, em poucos lances de xeque. */
function findMissedAttack(best: Step[]): Problem | null {
  const first = best[0]?.move;
  if (!first) return null;
  const enemy = otherSide(first.color);
  const canCastle = (fen: string) => Object.values(new Chess(fen).getCastlingRights(enemy)).some(Boolean);
  const end = best.findIndex(
    ({ move }, i) => i <= 5 && move.color === enemy && move.piece === 'k' && /\+/.test(best[i - 1]?.move.san ?? ''),
  );
  const forced = best[end]?.move;
  if (!forced || !canCastle(first.before) || !canCastle(forced.before)) return null;
  if (new Chess(forced.after).findPiece({ type: 'q', color: first.color }).length === 0) return null;
  const sans = sanLine(best.slice(0, end + 1));
  return {
    motif: 'missedAttack',
    text: phrase(
      'missed-attack',
      both(
        `Deixou passar um ataque ao rei: ${sans}. O rei adversário sai do lugar e não pode mais rocar.`,
        `Missed an attack on the king: ${sans}. The enemy king is forced to move and can no longer castle.`,
      ),
      both(
        `Dava para tirar o rei adversário do lugar com ${sans}, e ele não poderia mais rocar.`,
        `The enemy king could have been dragged out with ${sans}, losing the right to castle.`,
      ),
    ),
    tip: phrase(
      'tip-attack',
      both(
        'Antes de recuar ou fazer um lance tranquilo, veja se existe uma sequência com xeque que force o rei adversário a andar.',
        'Before you retreat or play a quiet move, see whether a sequence of checks can force the enemy king to walk.',
      ),
    ),
  };
}

/** O que a melhor resposta faz de concreto; null quando nada se confirma no tabuleiro. */
function describeReply(reply: Move | undefined, pv: string[], previous: Move): Problem | null {
  if (!reply) return null;
  // Sair do xeque ou trocar sem lucro não explica por que o lance foi ruim.
  const gain = settledBalance(walk(reply.before, [reply.lan, ...pv], reply.color))?.last ?? 0;
  if ((reply.captured && gain < 1) || new Chess(reply.before).isCheck()) return null;
  const purpose = describePurpose(reply, pv, previous);
  if (!purpose) return null;
  const { san } = reply;
  return {
    motif: 'other',
    text: phrase(
      'reply',
      both(`O adversário responde com ${san}, que ${purpose.pt}.`, `The opponent answers with ${san}, which ${purpose.en}.`),
      both(`Dá tempo para ${san}, que ${purpose.pt}.`, `Gives the opponent time for ${san}, which ${purpose.en}.`),
      both(
        `Agora ${san} é um bom lance para o adversário: ${purpose.pt}.`,
        `Now ${san} is a good move for the opponent: it ${purpose.en}.`,
      ),
    ),
    tip: THINK_TIP,
  };
}

/** Sem motivo confirmado, diz só o que a avaliação mostra: de onde para onde a posição foi. */
function describeSwing(before: Score, after: Score, me: Color): Problem {
  const level = (score: Score) => {
    const win = winPercent(score, me);
    if (win >= 85) return both('ganha', 'winning');
    if (win >= 60) return both('favorável', 'favorable'); // "era ganha e ficou melhor" soaria como elogio
    if (win > 40) return both('equilibrada', 'level');
    return win > 15 ? both('pior', 'worse') : both('perdida', 'lost');
  };
  const from = level(before);
  const to = level(after);
  const side = SIDE_NAME[me];
  const text = (): Phrase => {
    if (from.pt !== to.pt) {
      return phrase(
        'swing',
        both(
          `A posição das ${side.pt} era ${from.pt} e ficou ${to.pt}.`,
          `${side.en}'s position was ${from.en} and is now ${to.en}.`,
        ),
        both(
          `As ${side.pt} saem de uma posição ${from.pt} para uma ${to.pt}.`,
          `This takes ${side.en} from a ${from.en} position to a ${to.en} one.`,
        ),
      );
    }
    if (before.type === 'cp' && after.type === 'cp') {
      const lost = pawns(Math.abs(before.value - after.value) / 100);
      return phrase(
        'swing-size',
        both(`Na avaliação do computador, custa ${lost.pt}.`, `By the computer's count, this costs ${lost.en}.`),
        both(
          `O computador vê a posição das ${side.pt} piorar em ${lost.pt}.`,
          `The computer sees ${side.en}'s position drop by ${lost.en}.`,
        ),
      );
    }
    return phrase('swing-plain', both('Havia coisa melhor aqui.', 'There was something better here.'));
  };
  return { motif: 'other', text: text(), tip: THINK_TIP };
}

/** Lance de rei ou de peão que protegia o rei, respondido com xeque pela engine. */
function findExposedKing(move: Move, reply: Move | undefined): Problem | null {
  if (!reply || !isCheck(reply) || isCastling(move) || new Chess(move.before).isCheck()) return null;
  const board = new Chess(move.after);
  if (board.findPiece({ type: 'q', color: otherSide(move.color) }).length === 0) return null;
  const king = board.findPiece({ type: 'k', color: move.color })[0];
  if (!king) return null;
  const files = Math.abs(king.charCodeAt(0) - move.from.charCodeAt(0));
  const ranks = (Number(move.from[1]) - Number(king[1])) * (move.color === 'w' ? 1 : -1);
  const shield = move.piece === 'p' && files <= 1 && ranks >= 1 && ranks <= 2;
  if (move.piece !== 'k' && !shield) return null;
  const { san } = reply;
  return {
    motif: 'exposedKing',
    text: shield
      ? phrase(
          'exposed-shield',
          both(
            `Tira um peão que protegia o rei: o adversário já responde com xeque (${san}).`,
            `Moves a pawn that was sheltering the king, and the opponent answers with a check right away (${san}).`,
          ),
          both(
            `Sem esse peão na frente, o rei já leva xeque de ${san}.`,
            `Without that pawn in front, the king runs straight into ${san}.`,
          ),
        )
      : phrase(
          'exposed-king',
          both(
            `Leva o rei para uma casa exposta: o adversário já responde com xeque (${san}).`,
            `Walks the king onto an exposed square, and the opponent answers with a check right away (${san}).`,
          ),
          both(
            `O rei não está seguro em ${move.to}: ${san} já vem com xeque.`,
            `The king isn't safe on ${move.to}: ${san} comes with check.`,
          ),
        ),
    tip: phrase(
      'tip-shield',
      both(
        'Enquanto o adversário tiver a dama, mantenha peões na frente do seu rei e evite passear com ele.',
        'While your opponent has a queen, keep pawns in front of your king and avoid taking it for a walk.',
      ),
    ),
  };
}

function findOpeningProblem(move: Move): Problem | null {
  const before = new Chess(move.before);
  if (before.moveNumber() > 12) return null;
  const canCastle = (chess: Chess) => Object.values(chess.getCastlingRights(move.color)).some(Boolean);
  if (!isCastling(move) && canCastle(before) && !canCastle(new Chess(move.after))) {
    return {
      motif: 'castling',
      text: phrase(
        'castling',
        both(
          'Perde o direito ao roque, a jogada que coloca o rei em segurança no canto.',
          'Gives up the right to castle, the move that tucks the king safely into the corner.',
        ),
      ),
      tip: phrase(
        'tip-castling',
        both(
          'No começo da partida, não mova o rei nem as torres antes de rocar, a não ser que precise.',
          "Early in the game, don't move your king or rooks before castling unless you have to.",
        ),
      ),
    };
  }
  const home = HOME[move.color];
  const undeveloped = (['n', 'b'] as const).flatMap((type) =>
    home[type].filter((square) => {
      const piece = before.get(square);
      return piece?.type === type && piece.color === move.color;
    }),
  ).length;
  const minor = move.piece === 'n' || move.piece === 'b' ? move.piece : null;
  if (
    minor &&
    !home[minor].includes(move.from) &&
    !move.captured &&
    undeveloped >= 2 &&
    before.attackers(move.from, otherSide(move.color)).length === 0
  ) {
    return {
      motif: 'development',
      text: phrase(
        'development',
        both(
          `Move de novo uma peça que já estava em jogo e não corria perigo, com ${undeveloped} cavalos ou bispos ainda parados na casa inicial.`,
          `Moves the same piece again when it wasn't in danger, with ${undeveloped} knights or bishops still on their starting squares.`,
        ),
      ),
      tip: phrase(
        'tip-development',
        both(
          'No começo, traga uma peça nova para o jogo a cada lance: cavalos, bispos e depois o roque.',
          'In the opening, bring out a new piece with every move: knights, bishops, then castle.',
        ),
      ),
    };
  }
  return null;
}

export function drawReason(fen: string): Localized {
  const chess = new Chess(fen);
  if (chess.isStalemate()) return both('afogamento', 'stalemate');
  if (chess.isInsufficientMaterial()) return both('falta de material para dar mate', 'insufficient material');
  if (chess.isDrawByFiftyMoves()) return both('regra dos 50 lances', 'the 50-move rule');
  return both('repetição de posição', 'repetition');
}

/** Peça própria que estava atacada e sem defesa, e que o lance resolve sem sair do lugar. */
function findProtected(move: Move, before: Chess, board: Chess): Localized | null {
  const enemy = otherSide(move.color);
  for (const { square, type } of piecesOf(board, move.color)) {
    if (type === 'k' || square === move.to) continue;
    if (before.attackers(square, enemy).length === 0) continue;
    if (before.attackers(square, move.color).length > 0) continue;
    const piece = pieceOn(type, square);
    if (board.attackers(square, enemy).length === 0) {
      return both(`corta o ataque contra ${piece.pt}`, `cuts off the attack on ${piece.en}`);
    }
    if (board.attackers(square, move.color).length > 0) {
      return both(
        `defende ${piece.pt}, na mira e até então sem defesa`,
        `defends ${piece.en}, which was under attack with no protection`,
      );
    }
  }
  return null;
}

/**
 * O que o lance faz de concreto, sempre conferido no tabuleiro; null quando nada se confirma.
 * Vem como oração sem sujeito ("defende o peão em e5"), para caber em qualquer frase.
 */
function describePurpose(move: Move, replyPv: string[], previous: Move | null): Localized | null {
  const enemy = otherSide(move.color);
  const before = new Chess(move.before);
  const board = new Chess(move.after);

  // Em xeque não há "ameaça evitada": o lance já é obrigado a responder.
  const threat = before.isCheck() ? undefined : mateThreat(move.before, enemy);
  if (threat && !board.moves().some((san) => san.endsWith('#'))) {
    return both(`impede a ameaça de xeque-mate com ${threat}`, `stops the threat of checkmate with ${threat}`);
  }
  if (isCastling(move)) {
    return both('tira o rei do centro e traz a torre para o jogo', 'gets the king out of the center and brings the rook into the game');
  }
  const steps = walk(move.before, [move.lan, ...replyPv], move.color);
  const balance = settledBalance(steps);
  const forked = balance && balance.last >= 2 && isFork(steps) ? threats(move) : null;
  if (forked) {
    const attack = describeTargets(forked.length, listOf(forked.map(({ type, square }) => pieceOn(type, square))));
    if (!move.captured) return attack;
    const prey = pieceOn(move.captured, move.to);
    return both(`captura ${prey.pt} e ${attack.pt}`, `takes ${prey.en} and ${attack.en}`);
  }
  if (move.captured) {
    if (previous?.captured && previous.to === move.to) {
      return both(`recaptura em ${move.to}`, `takes back on ${move.to}`);
    }
    const target = move.isEnPassant()
      ? both('o peão en passant', 'the pawn en passant')
      : pieceOn(move.captured, move.to);
    const profit = balance ? Math.min(balance.first, balance.last) : 0;
    if (!move.isEnPassant() && before.attackers(move.to, enemy).length === 0 && profit >= VALUE[move.captured]) {
      return both(`captura de graça ${target.pt}`, `takes ${target.en} for free`);
    }
    if (profit >= 1) return both(`captura ${target.pt} e sai no lucro`, `takes ${target.en} and comes out ahead`);
    const recaptured = steps[1]?.move.captured && steps[1].move.to === move.to;
    if (move.piece === 'p' && move.captured === 'p') return both(`troca peões em ${move.to}`, `trades pawns on ${move.to}`);
    return recaptured && balance?.first === 0 && move.captured !== 'p'
      ? both(`troca peças de mesmo valor, capturando ${target.pt}`, `makes an even trade by taking ${target.en}`)
      : both(`captura ${target.pt}`, `takes ${target.en}`);
  }
  if (move.promotion) return both(`promove o peão em ${move.to}`, `promotes the pawn on ${move.to}`);
  if (before.isCheck()) return both('sai do xeque', 'gets out of check');

  const safe = move.piece !== 'k' && board.attackers(move.to, enemy).length === 0;
  if (safe) {
    const undefended = before.attackers(move.from, move.color).length === 0;
    const threatened = before.attackers(move.from, enemy).some((square) => {
      const attacker = before.get(square);
      return undefended || (attacker && attacker.type !== 'k' && VALUE[attacker.type] < VALUE[move.piece]);
    });
    if (threatened) {
      return both(
        `tira ${PIECE[move.piece].pt} de ${move.from}, onde corria perigo`,
        `moves ${PIECE[move.piece].en} away from ${move.from}, where it was in danger`,
      );
    }
  }
  const guarded = findProtected(move, before, board);
  if (guarded) return guarded;
  const mate = board.isCheck() ? undefined : mateThreat(move.after, move.color);
  if (mate) return both(`ameaça xeque-mate com ${mate}`, `threatens checkmate with ${mate}`);
  if (safe) {
    const attacked = threats(move).find(({ type }) => type !== 'k');
    if (attacked) return describeTargets(1, pieceOn(attacked.type, attacked.square));
  }
  if ((move.piece === 'n' || move.piece === 'b') && HOME[move.color][move.piece].includes(move.from)) {
    return both(`coloca ${PIECE[move.piece].pt} em jogo`, `brings ${PIECE[move.piece].en} into the game`);
  }
  if (board.isCheck()) return both('dá xeque', 'gives check');
  return describePlan(move, board);
}

const BISHOP_EXITS: Square[] = ['b2', 'd2', 'e2', 'g2', 'b7', 'd7', 'e7', 'g7'];

/** Ideias tranquilas: centro, peão passado, coluna aberta, bispo que ganha caminho, rei no final. */
function describePlan(move: Move, board: Chess): Localized | null {
  const file = move.to.charAt(0);
  const pawnsOn = (files: string[]) =>
    board
      .board()
      .flat()
      .filter((piece) => piece !== null)
      .filter(({ type, square }) => type === 'p' && files.includes(square.charAt(0)));
  if (move.piece === 'p') {
    const forward = move.color === 'w' ? 1 : -1;
    const near = [-1, 0, 1].map((step) => String.fromCharCode(file.charCodeAt(0) + step));
    const blocked = pawnsOn(near).some(
      ({ color, square }) => color !== move.color && (Number(square[1]) - Number(move.to[1])) * forward > 0,
    );
    if (!blocked) return both('avança um peão passado', 'pushes a passed pawn');
    if (['d4', 'e4', 'd5', 'e5'].includes(move.to)) {
      return both('ocupa o centro com um peão', 'puts a pawn in the center');
    }
    const before = new Chess(move.before);
    const opened = HOME[move.color].b.some((square) => {
      const piece = before.get(square);
      if (piece?.type !== 'b' || piece.color !== move.color) return false;
      const isOut = (chess: Chess) =>
        BISHOP_EXITS.some((exit) => !chess.get(exit) && chess.attackers(exit, move.color).includes(square));
      return !isOut(before) && isOut(board);
    });
    if (opened) return both('abre caminho para o bispo', 'opens a path for the bishop');
  }
  if (move.piece === 'r' && file !== move.from.charAt(0) && pawnsOn([file]).length === 0) {
    return both('coloca a torre numa coluna aberta', 'puts the rook on an open file');
  }
  if (move.piece === 'k' && !/q/i.test(move.after.split(' ')[0] ?? '')) {
    const distance = (square: string) =>
      Math.max(Math.abs(square.charCodeAt(0) - 100.5), Math.abs(Number(square[1]) - 4.5));
    if (distance(move.to) < distance(move.from)) {
      return both('leva o rei para mais perto do centro', 'brings the king closer to the center');
    }
  }
  return null;
}

/** Por que o lance ganhou a classe especial. */
function describeSpecial(special: Special, move: Move): Phrase {
  if (special.quality === 'great') return describeOnlyMove(special, move);
  return special.quality === 'brilliant' ? describeSacrifice(special, move) : describeTrap(special, move);
}

function describeOnlyMove({ first, second }: Extract<Special, { quality: 'great' }>, move: Move): Phrase {
  const win = winPercent(first, move.color);
  const kept = win >= 85 ? both('a vitória', 'the win') : win >= 60 ? both('a vantagem', 'the advantage') : both('o equilíbrio', 'the balance');
  const next = scoreText(second.score);
  return phrase(
    'great',
    both(
      `O único lance que mantém ${kept.pt}: com ${second.san}, a segunda opção, ${next.pt}.`,
      `The only move that keeps ${kept.en}: after ${second.san}, the next best, ${next.en}.`,
    ),
    both(
      `Difícil de achar: nenhum outro lance chega perto. Com ${second.san}, o segundo melhor, ${next.pt}.`,
      `Hard to find: nothing else comes close. After ${second.san}, the second best, ${next.en}.`,
    ),
  );
}

function describeSacrifice({ line, score }: Extract<Special, { quality: 'brilliant' }>, move: Move): Phrase {
  const accept = line[1]?.move;
  const next = line[2]?.move.san;
  const type = accept?.captured ?? move.piece;
  const piece = pieceOn(type, accept?.to ?? move.to);
  const taken = accept?.san ?? '';
  const back = settledBalance(line)?.last ?? null;
  const regained = back !== null && back >= 0 ? lineUntil(line.slice(2), back) : null;
  const outcome = (): Localized => {
    if (!next) return both('a posição continua boa', 'the position is still good');
    if (score.type === 'mate') {
      return next.endsWith('#')
        ? both(`${next} é xeque-mate`, `${next} is checkmate`)
        : both(`${next} começa um mate forçado em ${score.moves}`, `${next} starts a forced mate in ${score.moves}`);
    }
    if (regained) {
      const sans = sanLine(regained);
      return back === 0
        ? both(`${sans} recupera todo o material`, `${sans} wins all the material back`)
        : both(`${sans} recupera tudo com lucro`, `${sans} wins it all back and more`);
    }
    const behind = back !== null ? both(' mesmo com material a menos', ' despite being down material') : both('', '');
    if (winPercent(score, move.color) < 55) {
      return both(`${next} mantém o jogo equilibrado${behind.pt}`, `${next} keeps the game balanced${behind.en}`);
    }
    const result = scoreText(score);
    return both(`vem ${next}, e ${result.pt}${behind.pt}`, `${next} follows, and ${result.en}${behind.en}`);
  };
  const { pt, en } = outcome();
  if (accept && accept.to !== move.to) {
    return phrase(
      'brilliant-left',
      both(
        `Deixa ${piece.pt} à disposição de propósito: depois de ${taken}, ${pt}.`,
        `Leaves ${piece.en} for the taking on purpose: after ${taken}, ${en}.`,
      ),
      both(`Oferece ${piece.pt}. Se o adversário aceitar com ${taken}, ${pt}.`, `Offers ${piece.en}. If the opponent accepts with ${taken}, ${en}.`),
    );
  }
  return phrase(
    'brilliant',
    both(`Sacrifica ${piece.pt}: depois de ${taken}, ${pt}.`, `Sacrifices ${piece.en}: after ${taken}, ${en}.`),
    both(`Entrega ${piece.pt} de propósito. Se ${taken}, ${pt}.`, `Gives up ${piece.en} on purpose. After ${taken}, ${en}.`),
  );
}

function describeTrap({ line, score, safe, onlySafe }: Extract<Special, { quality: 'tricky' }>, move: Move): Phrase {
  const bait = line[1]?.move;
  const answer = line[2]?.move.san ?? '';
  const prey = pieceOn(bait?.captured ?? 'p', bait?.to ?? move.to);
  const san = bait?.san ?? '';
  const lure =
    move.captured && bait?.to === move.to
      ? both(`a recaptura ${san} parece natural`, `taking back with ${san} looks natural`)
      : both(`${san} parece ganhar ${prey.pt}`, `${san} looks like it wins ${prey.en}`);
  const won = settledBalance(line)?.last ?? 0;
  const sequence = won >= 2 ? lineUntil(line.slice(2), won) : null;
  const punished = (): Localized => {
    if (answer.endsWith('#')) return both(`leva xeque-mate com ${answer}`, `runs into ${answer}, checkmate`);
    if (score.type === 'mate') return both(`perde para ${answer}, com mate em ${score.moves}`, `loses to ${answer}, with mate in ${score.moves}`);
    if (sequence) return both(`perde material: ${sanLine(sequence)}`, `loses material: ${sanLine(sequence)}`);
    const result = scoreText(score);
    return both(`depois de ${answer} ${result.pt}`, `after ${answer} ${result.en}`);
  };
  const { pt, en } = punished();
  const first = onlySafe
    ? both(`Só ${safe.san} segura a posição.`, `Only ${safe.san} holds.`)
    : both(`O certo é responder com ${safe.san}.`, `The right reply is ${safe.san}.`);
  const second = onlySafe
    ? both(`A única resposta boa é ${safe.san}.`, `The only good reply is ${safe.san}.`)
    : both(`Melhor é deixar a isca de lado e jogar ${safe.san}.`, `Better to leave the bait alone and play ${safe.san}.`);
  return phrase(
    'tricky',
    both(`Arma uma cilada: ${lure.pt}, mas ${pt}. ${first.pt}`, `Sets a trap: ${lure.en}, but ${en}. ${first.en}`),
    both(`Tem veneno: ${lure.pt}, mas ${pt}. ${second.pt}`, `There's poison here: ${lure.en}, but ${en}. ${second.en}`),
  );
}

export type Explanation = { comment: Localized; tip: Localized | null; motif: Motif | null };

/**
 * Texto do lance. O comentário pode citar o melhor lance; a dica nunca cita,
 * para servir de pista nos exercícios.
 */
export function explainMove(input: {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  quality: MoveQuality;
  special: Special | null;
  opening: Opening | null;
  onlyMove: boolean;
  previous: Move | null;
  pick: Pick;
}): Explanation {
  const { move, before, after, quality, special, opening, onlyMove, previous, pick } = input;
  const plain = (comment: Localized): Explanation => ({ comment, tip: null, motif: null });
  if (after.score.type === 'mate' && after.score.moves === 0) return plain(both('Xeque-mate.', 'Checkmate.'));
  if (onlyMove) return plain(both('Era o único lance legal.', 'It was the only legal move.'));

  const purpose = describePurpose(move, after.lines[0]?.pv ?? [], previous);
  const purposeText = purpose && sentence(purpose);
  if (special) {
    const why = pick(describeSpecial(special, move));
    return plain(special.quality === 'great' ? join(purposeText, why) : why);
  }

  const bestPv = before.lines[0]?.pv ?? [];
  const bestMove = playLine(before.fen, bestPv.slice(0, 1))[0];
  const best = bestMove ? both(bestMove.san, bestMove.san) : both('outro lance', 'another move');
  const isBad = !['best', 'good', 'book'].includes(quality);
  const problem = quality === 'best' || quality === 'book' ? null : findProblem(move, before, after, isBad);
  const motif = problem?.motif ?? null;
  // Esses textos já dizem o melhor lance.
  const citesBest = motif === 'missedMate' || motif === 'missedMaterial' || motif === 'missedAttack';

  if (isBad) {
    const missed = quality === 'miss';
    const vague = motif === null || motif === 'other';
    // Sem perda concreta para contar, o que ajuda é saber o que o melhor lance fazia.
    const inCheck = new Chess(before.fen).isCheck(); // sair do xeque todo lance legal faz
    const idea = bestMove && !inCheck && (vague || missed) ? describePurpose(bestMove, bestPv.slice(1), previous) : null;
    const better = citesBest ? null : pick(motif === 'allowedMate' && after.score.type === 'mate' ? describeEscape(best, after.score.moves) : describeBest(best, idea));
    const chance = missed && previous ? pick(describeChance(previous.san)) : null;
    const text = problem && !(missed && vague) ? pick(problem.text) : null;
    return {
      comment: join(chance, text, better),
      tip: pick(problem?.tip ?? THINK_TIP),
      motif: vague ? (missed ? 'missedChance' : 'other') : motif,
    };
  }
  if (after.lines.length === 0) {
    const reason = drawReason(move.after);
    return {
      comment: both(`A partida termina empatada por ${reason.pt}.`, `The game ends in a draw by ${reason.en}.`),
      tip: null,
      motif,
    };
  }
  if (quality === 'book') {
    const theory = opening
      ? phrase(
          'book-named',
          both(`Teoria de abertura: ${opening.name}.`, `Opening theory: ${opening.name}.`),
          both(`Esta posição se chama ${opening.name}.`, `This position is known as ${opening.name}.`),
        )
      : phrase(
          'book',
          both('Lance de teoria.', 'A book move.'),
          both('Ainda dentro da teoria.', 'Still in the opening books.'),
        );
    return plain(join(pick(theory), purposeText));
  }

  const text = problem ? pick(problem.text) : purposeText;
  const verdict = describeVerdict({ move, before, after, quality, best, silent: citesBest, hasText: text !== null });
  return { comment: join(text, verdict && pick(verdict)), tip: null, motif };
}

/** Mate longo pode estar só além do que a busca viu; aí o texto não promete que o lance escapava. */
const describeEscape = (best: Localized, moves: number): Phrase =>
  moves <= 3
    ? phrase(
        'best-escape',
        both(`${best.pt} evitava esse mate.`, `The way to prevent it was ${best.en}.`),
        both(`Com ${best.pt}, esse mate não existia.`, `After ${best.en}, that mate isn't there.`),
      )
    : phrase(
        'best-resist',
        both(`${best.pt} resistia mais.`, `The tougher defense was ${best.en}.`),
        both(`Com ${best.pt}, o computador não via mate forçado.`, `After ${best.en}, the computer saw no forced mate.`),
      );

const describeBest = (best: Localized, idea: Localized | null): Phrase =>
  idea
    ? phrase(
        'best-idea',
        both(`Melhor era ${best.pt}, que ${idea.pt}.`, `The better move was ${best.en}, which ${idea.en}.`),
        both(`O lance certo era ${best.pt}, que ${idea.pt}.`, `The right move was ${best.en}, which ${idea.en}.`),
        both(`Valia mais ${best.pt}: ${idea.pt}.`, `Stronger was ${best.en}: it ${idea.en}.`),
      )
    : phrase(
        'best',
        both(`Melhor era ${best.pt}.`, `The better move was ${best.en}.`),
        both(`O lance certo era ${best.pt}.`, `The right move was ${best.en}.`),
        both(`Aqui cabia ${best.pt}.`, `The move here was ${best.en}.`),
      );

const describeChance = (mistake: string): Phrase =>
  phrase(
    'miss',
    both(`O adversário errou com ${mistake}, mas a chance passou.`, `The opponent slipped with ${mistake}, but the chance got away.`),
    both(`Chance perdida: ${mistake} era um erro que dava para aproveitar.`, `A missed chance: ${mistake} was a mistake that could be punished.`),
    both(`${mistake} abria uma oportunidade, e ela ficou para trás.`, `${mistake} left a door open, and it went unnoticed.`),
  );

/** Comparação com a escolha da engine, para lances bons. */
function describeVerdict(input: {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  quality: MoveQuality;
  best: Localized;
  silent: boolean;
  hasText: boolean;
}): Phrase | null {
  const { move, before, after, quality, best, silent, hasText } = input;
  if (quality === 'good') {
    if (silent) return null;
    return phrase(
      'good',
      both(`${best.pt} era um pouco melhor.`, `Slightly better was ${best.en}.`),
      both(`Bom lance, mas ${best.pt} era mais preciso.`, `A good move, though ${best.en} was more precise.`),
      both(`Quase igual a ${best.pt}, a primeira opção.`, `Almost as good as ${best.en}, the top choice.`),
    );
  }
  const second = before.lines[1];
  const secondSan = second ? playLine(before.fen, second.pv.slice(0, 1))[0]?.san : undefined;
  const drop = second ? winPercent(before.score, move.color) - winPercent(second.score, move.color) : 0;
  const isEngineMove = before.lines[0]?.pv[0] === move.lan;
  if (isEngineMove && second && secondSan && drop >= 10) {
    const next = scoreText(second.score);
    return phrase(
      'far-best',
      both(
        `De longe o melhor lance: com ${secondSan}, a segunda opção, ${next.pt}.`,
        `By far the best move: after ${secondSan}, the second option, ${next.en}.`,
      ),
      both(
        `Bem melhor que ${secondSan}, a segunda opção, em que ${next.pt}.`,
        `Much better than ${secondSan}, the second option, where ${next.en}.`,
      ),
    );
  }
  if (
    before.score.type === 'mate' &&
    after.score.type === 'mate' &&
    before.score.winner === move.color &&
    after.score.moves >= before.score.moves
  ) {
    return phrase(
      'slower-mate',
      both(`O mate continua possível, mas ${best.pt} era mais rápido.`, `Mate is still on the board, but ${best.en} was faster.`),
    );
  }
  if (hasText) return null;
  return isEngineMove
    ? phrase(
        'engine-move',
        both('É o lance recomendado aqui.', 'This is the recommended move here.'),
        both('Não havia nada melhor.', 'There was nothing better.'),
        both('O computador também jogaria este.', 'The computer would play this too.'),
      )
    : phrase(
        'engine-equal',
        both(`Equivale a ${best.pt}, o lance recomendado.`, `Just as good as ${best.en}, the recommended move.`),
        both(`Tão bom quanto ${best.pt}, a escolha do computador.`, `Every bit as good as ${best.en}, the computer's choice.`),
      );
}

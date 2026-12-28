import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';

import type { Color, MoveQuality, PositionEval, Score } from '@/types';

import { otherSide, winPercent } from './score';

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
  | 'exposedKing'
  | 'castling'
  | 'development'
  | 'other';

type Problem = { motif: Motif; text: string; tip: string };
type Step = { move: Move; balance: number }; // saldo de material acumulado, para o lado pedido
type Balance = { first: number; last: number };

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE: Record<PieceSymbol, string> = {
  p: 'o peão',
  n: 'o cavalo',
  b: 'o bispo',
  r: 'a torre',
  q: 'a dama',
  k: 'o rei',
};
const HOME: Record<Color, { n: Square[]; b: Square[] }> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
};
export const SIDE_NAME: Record<Color, string> = { w: 'brancas', b: 'pretas' };

const POINTS_HINT = 'peão vale 1, cavalo e bispo 3, torre 5, dama 9';
const points = (n: number) => (n === 1 ? '1 ponto' : `${n} pontos`);

export function scoreText(score: Score): string {
  if (score.type === 'mate') {
    const side = SIDE_NAME[score.winner];
    return score.moves === 0 ? `xeque-mate das ${side}` : `mate em ${score.moves} para as ${side}`;
  }
  const pawns = Math.abs(score.value) / 100;
  if (pawns < 0.3) return 'igualdade';
  const side = SIDE_NAME[score.value > 0 ? 'w' : 'b'];
  if (pawns >= 10) return `vantagem decisiva das ${side}`;
  return `vantagem das ${side} (${pawns.toFixed(1).replace('.', ',')} ${pawns < 2 ? 'peão' : 'peões'})`;
}

/** Joga uma linha UCI a partir de `fen`, parando no primeiro lance que não se aplica. */
export function playLine(fen: string, ucis: string[]): Move[] {
  const chess = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of ucis) {
    try {
      moves.push(chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }));
    } catch {
      break;
    }
  }
  return moves;
}

function walk(fen: string, ucis: string[], side: Color): Step[] {
  let balance = 0;
  return playLine(fen, ucis.slice(0, 12)).map((move) => {
    const gained =
      (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);
    balance += move.color === side ? gained : -gained;
    return { move, balance };
  });
}

const noisy = (step: Step | undefined) => Boolean(step?.move.captured ?? step?.move.promotion);

/** Saldo só onde a linha está quieta; no meio de uma troca ele mente. Null = nunca se aquieta. */
function settledBalance(steps: Step[]): Balance | null {
  const quiet = steps.filter((step, i) => !noisy(step) && !noisy(steps[i + 1]));
  const first = quiet[0];
  const last = quiet.at(-1);
  return first && last ? { first: first.balance, last: last.balance } : null;
}

/** A linha até o saldo chegar a `target` sem recaptura em seguida; null se não couber numa frase. */
function lineUntil(steps: Step[], target: number): Step[] | null {
  const end = steps.findIndex(
    ({ balance }, i) => (target < 0 ? balance <= target : balance >= target) && !noisy(steps[i + 1]),
  );
  return end < 0 || end > 7 ? null : steps.slice(0, end + 1);
}

const sanLine = (steps: Step[]) => steps.map(({ move }) => move.san).join(' ');

/** Saldo depois que acabam as capturas seguidas na casa onde o lance `start` capturou. */
function balanceAfterExchange(steps: Step[], start: number): number {
  const square = steps[start]?.move.to;
  let end = start;
  while (steps[end + 1]?.move.captured && steps[end + 1]?.move.to === square) end++;
  return steps[end]?.balance ?? 0;
}

const piecesOf = (chess: Chess, color: Color) =>
  chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .filter((piece) => piece.color === color);

/** Peças adversárias que o lance passa a ameaçar: valem mais que o atacante ou estão sem defesa. */
function threats(move: Move): { square: Square; name: string }[] {
  const board = new Chess(move.after);
  const before = new Chess(move.before);
  const enemy = otherSide(move.color);
  const value = VALUE[move.promotion ?? move.piece];
  return piecesOf(board, enemy)
    .filter(
      ({ square, type }) =>
        type !== 'p' &&
        board.attackers(square, move.color).includes(move.to) &&
        !before.attackers(square, move.color).includes(move.from) &&
        (type === 'k' || VALUE[type] > value || board.attackers(square, enemy).length === 0),
    )
    .map(({ square, type }) => ({ square, name: `${PIECE[type]} em ${square}` }));
}

function describeAttack(move: Move, names: string[]): string {
  const [only = ''] = names;
  const prey = move.captured ? `captura ${PIECE[move.captured]} em ${move.to}` : '';
  if (names.length > 1) return `${move.san}, que ${prey && `${prey} e `}ataca ao mesmo tempo ${joinNames(names)}`;
  if (only.startsWith(PIECE.k)) return prey ? `${move.san}, que ${prey} com xeque` : `${move.san}, com xeque`;
  return `${move.san}, que ${prey && `${prey} e `}ataca ${only}`;
}

const joinNames = (names: string[]) => `${names.slice(0, -1).join(', ')} e ${names.at(-1) ?? ''}`;

/** Ataque duplo confirmado: a peça ameaça dois alvos e, na própria linha, captura um deles a seguir. */
function findFork(steps: Step[]): string | null {
  const fork = steps[0]?.move;
  const follow = steps[2]?.move;
  if (!fork || !follow?.captured || follow.from !== fork.to) return null;
  const targets = threats(fork);
  if (targets.length < 2 || !targets.some(({ square }) => square === follow.to)) return null;
  return describeAttack(fork, targets.map(({ name }) => name));
}

/**
 * Peça que a melhor resposta captura de fato. O prejuízo precisa estar confirmado pelo saldo da linha
 * ou, em lance ruim, pela própria troca: na pior hipótese o adversário perde a peça que capturou.
 */
function findHanging(played: Step[], balance: Balance | null, baseline: number, isError: boolean): Problem | null {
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
  const exchange =
    VALUE[reply.captured] - (undefended ? 0 : VALUE[reply.piece]) - (own.captured ? VALUE[own.captured] : 0);
  if (!confirmed && !(isError && exchange >= 2)) return null;

  const piece = `${PIECE[reply.captured]} em ${reply.to}`;
  const before = new Chess(own.before);
  const cheaper = reply.piece !== 'k' && VALUE[reply.piece] < VALUE[reply.captured];
  const outcome = !confirmed ? 'captura' : undefended && loss >= VALUE[reply.captured] ? 'captura de graça' : 'captura e sai no lucro';
  const state = undefended ? 'sem defesa' : cheaper ? 'na mira de uma peça que vale menos' : 'com pouca defesa';
  const others = threats(reply).map(({ name }) => name);
  const extra =
    others.length > 1
      ? ` E ainda ataca ao mesmo tempo ${joinNames(others)}.`
      : others[0] && !others[0].startsWith(PIECE.k)
        ? ` E ainda ataca ${others[0]}.`
        : '';
  if (reply.to === own.to) {
    return {
      motif: 'hanging',
      text: `Coloca ${piece} ${state}: ${reply.san} ${outcome}.${extra}`,
      tip: 'Antes de soltar a peça, olhe a casa de destino: quem do adversário pode capturar ali? Você consegue recapturar sem prejuízo?',
    };
  }
  if (before.attackers(reply.to, reply.color).includes(reply.from)) {
    return {
      motif: 'hanging',
      text: `Não cuida da ameaça: ${piece} fica ${state}, e ${reply.san} ${outcome}.${extra}`,
      tip: 'Antes de jogar, veja se alguma peça sua está atacada e sem defesa. Se estiver, resolva isso primeiro.',
    };
  }
  return {
    motif: 'hanging',
    text: `Deixa ${piece} ${state}: ${reply.san} ${outcome}.${extra}`,
    tip: 'Antes de mover, pergunte o que aquela peça estava protegendo ou bloqueando. Depois do lance, alguma peça sua fica exposta?',
  };
}

function findProblem(move: Move, before: PositionEval, after: PositionEval, isError: boolean): Problem | null {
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
        text: 'Afogamento: o rei adversário não está em xeque, mas não sobrou nenhum lance legal. A partida empata na hora, e a posição estava ganha.',
        tip: 'Quando estiver ganhando, antes de cada lance confira se o adversário ainda terá alguma jogada. Se não tiver, o seu lance precisa ser xeque.',
      };
    }
    return {
      motif: 'threwDraw',
      text: `Empata por ${drawReason(move.after)} uma posição que estava melhor.`,
      tip: 'Com vantagem, não repita a mesma posição três vezes e não troque suas últimas peças sem necessidade.',
    };
  }
  if (after.score.type === 'mate' && after.score.winner === enemy) {
    if (before.score.type === 'mate' && before.score.winner === enemy) return null;
    const check = Boolean(reply && /[+#]/.test(reply.san));
    return {
      motif: 'allowedMate',
      text:
        after.score.moves === 1
          ? `Permite xeque-mate já na resposta${reply ? `: ${reply.san}` : ''}.`
          : `Permite xeque-mate em ${after.score.moves} lances${reply ? `, começando com ${reply.san}` : ''}.`,
      tip: check
        ? 'Antes de confirmar o lance, procure todos os xeques que o adversário poderá dar. Seu rei tem para onde fugir em cada um?'
        : 'Antes de confirmar o lance, veja quais peças adversárias apontam para o seu rei e quantas casas de fuga ele tem.',
    };
  }
  if (before.score.type === 'mate' && before.score.winner === me && after.score.type === 'cp' && target) {
    return {
      motif: 'missedMate',
      text:
        before.score.moves === 1
          ? `Deixou passar xeque-mate em um lance: ${target.san}.`
          : `Deixou passar xeque-mate em ${before.score.moves} lances, começando com ${target.san}.`,
      tip: /[+#]/.test(target.san)
        ? 'Antes de cada lance, procure todos os seus xeques e veja se o rei adversário consegue escapar. Um deles levava ao mate.'
        : 'Quando o rei adversário tem poucas casas, procure um lance que tire a última saída dele. O mate não começava com xeque.',
    };
  }

  const playedBalance = settledBalance(played);
  const baseline = settledBalance(best)?.last ?? 0;
  const loss = Math.max(0, -(playedBalance?.last ?? 0));
  const lost = findLoss(played, playedBalance, baseline, isError);
  // Sem ponto quieto na linha jogada, só afirma o ganho perdido se ele superar o melhor momento dela.
  const reached = playedBalance?.last ?? Math.max(...played.map((step) => step.balance));
  const missed = findMissedGain(best, baseline, reached);
  // Entre "perdeu" e "deixou de ganhar", conta o que valia mais.
  const material = baseline > loss ? (missed ?? lost) : (lost ?? missed);
  const concrete = material ?? findExposedKing(move, reply);
  // Em lance com perda pequena, só motivos concretos: nada de implicância com detalhe.
  if (concrete || !isError) return concrete;
  return findMissedAttack(best) ?? describeThreat(reply) ?? findOpeningProblem(move) ?? describeReply(reply);
}

function findLoss(played: Step[], balance: Balance | null, baseline: number, isError: boolean): Problem | null {
  const result = balance?.last ?? 0;
  const losesMaterial = result <= -2 && result <= baseline - 2;
  const fork = losesMaterial ? findFork(played.slice(1)) : null;
  if (fork) {
    return {
      motif: 'allowedFork',
      text: `Permite ${fork}. Não dá para salvar tudo.`,
      tip: FORK_TIP,
    };
  }
  const hanging = findHanging(played, balance, baseline, isError);
  const line = losesMaterial ? lineUntil(played.slice(1), result) : null;
  if (hanging || !line) return hanging;
  const final = line.at(-1)?.move;
  const victim = final?.captured && final.color === played[1]?.move.color && VALUE[final.captured] === -result;
  return {
    motif: 'lostMaterial',
    text:
      victim && final.captured
        ? `Perde ${PIECE[final.captured]} em ${final.to}: ${sanLine(line)}.`
        : `Perde material em poucos lances: ${sanLine(line)}. O prejuízo chega a ${points(-result)} (${POINTS_HINT}).`,
    tip: 'A perda não vem na primeira resposta. Imagine o lance mais forte do adversário e, depois dele, veja o que fica atacado.',
  };
}

const FORK_TIP =
  'Procure casas de onde uma única peça adversária ataca duas suas. Cuidado extra com cavalos, peões avançando e com o rei.';

function findMissedGain(best: Step[], gain: number, reached: number): Problem | null {
  const target = best[0]?.move;
  if (!target || gain < reached + 1 || gain < 1) return null;
  const isFree =
    Boolean(target.captured) &&
    !target.isEnPassant() &&
    new Chess(target.before).attackers(target.to, otherSide(target.color)).length === 0;
  // Um ponto só (um peão) já conta quando era de graça; nos demais casos, o ganho precisa ser claro.
  if (!isFree && (gain < 2 || gain < reached + 2)) return null;
  const fork = findFork(best);
  if (fork) {
    return {
      motif: 'missedMaterial',
      text: `Deixou passar ${fork}.`,
      tip: 'Procure um lance que ataque duas peças ao mesmo tempo: o adversário só consegue salvar uma.',
    };
  }
  // Peça defendida por preço igual ou menor só cai por causa do que vem depois: aí mostra a sequência.
  if (target.captured && !target.isEnPassant() && (isFree || VALUE[target.piece] < VALUE[target.captured])) {
    return {
      motif: 'missedMaterial',
      text: `Deixou de capturar ${PIECE[target.captured]} em ${target.to}${isFree ? ', que estava sem defesa' : ''}: ${target.san}.`,
      tip: isFree
        ? 'Antes de cada lance, procure peças adversárias sem defesa que você possa capturar de graça.'
        : 'Antes de cada lance, olhe todas as suas capturas e conte se a troca dá lucro.',
    };
  }
  const line = lineUntil(best, gain);
  if (!line) return null;
  return {
    motif: 'missedMaterial',
    text: `Deixou passar ${target.san}, que ganha material: ${sanLine(line)}.`,
    tip: target.captured
      ? 'Uma captura que parece ruim pode funcionar: depois dela, procure xeques e novas capturas antes de descartar.'
      : 'Além das capturas diretas, procure lances que criem uma ameaça difícil de defender.',
  };
}

const THINK_TIP =
  'Escolha dois lances possíveis e, para cada um, imagine a resposta mais incômoda do adversário. Só então decida.';

/** Sem prejuízo material confirmado: aponta só o que a resposta mais forte ataca no tabuleiro. */
function describeThreat(reply: Move | undefined): Problem | null {
  const names = reply ? threats(reply).map(({ name }) => name) : [];
  if (!reply || names.length === 0) return null;
  const double = names.length > 1;
  return {
    motif: double ? 'allowedFork' : 'other',
    text: `Permite ${describeAttack(reply, names)}.`,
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
  return {
    motif: 'missedAttack',
    text: `Deixou passar um ataque ao rei: ${sanLine(best.slice(0, end + 1))}. O rei adversário sai do lugar e não pode mais rocar.`,
    tip: 'Antes de recuar ou fazer um lance tranquilo, veja se existe uma sequência com xeque que force o rei adversário a andar.',
  };
}

const describeReply = (reply: Move | undefined): Problem => ({
  motif: 'other',
  text: `Piora a posição.${reply ? ` A resposta mais forte é ${reply.san}.` : ''}`,
  tip: THINK_TIP,
});

/** Lance de rei ou de peão que protegia o rei, respondido com xeque pela engine. */
function findExposedKing(move: Move, reply: Move | undefined): Problem | null {
  if (!reply || !/[+#]/.test(reply.san) || isCastling(move) || new Chess(move.before).isCheck()) return null;
  const board = new Chess(move.after);
  if (board.findPiece({ type: 'q', color: otherSide(move.color) }).length === 0) return null;
  const king = board.findPiece({ type: 'k', color: move.color })[0];
  if (!king) return null;
  const files = Math.abs(king.charCodeAt(0) - move.from.charCodeAt(0));
  const ranks = (Number(move.from[1]) - Number(king[1])) * (move.color === 'w' ? 1 : -1);
  const shield = move.piece === 'p' && files <= 1 && ranks >= 1 && ranks <= 2;
  if (move.piece !== 'k' && !shield) return null;
  return {
    motif: 'exposedKing',
    text: `${shield ? 'Tira um peão que protegia o rei' : 'Leva o rei para uma casa exposta'}: o adversário já responde com xeque (${reply.san}).`,
    tip: 'Enquanto o adversário tiver a dama, mantenha peões na frente do seu rei e evite passear com ele.',
  };
}

const isCastling = (move: Move) => move.isKingsideCastle() || move.isQueensideCastle();

function findOpeningProblem(move: Move): Problem | null {
  const before = new Chess(move.before);
  if (before.moveNumber() > 12) return null;
  const canCastle = (chess: Chess) => Object.values(chess.getCastlingRights(move.color)).some(Boolean);
  if (!isCastling(move) && canCastle(before) && !canCastle(new Chess(move.after))) {
    return {
      motif: 'castling',
      text: 'Perde o direito ao roque, a jogada que coloca o rei em segurança no canto.',
      tip: 'No começo da partida, não mova o rei nem as torres antes de rocar, a não ser que precise.',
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
      text: `Move de novo uma peça que já estava em jogo e não corria perigo, com ${undeveloped} cavalos ou bispos ainda parados na casa inicial.`,
      tip: 'No começo, traga uma peça nova para o jogo a cada lance: cavalos, bispos e depois o roque.',
    };
  }
  return null;
}

export function drawReason(fen: string): string {
  const chess = new Chess(fen);
  if (chess.isStalemate()) return 'afogamento';
  if (chess.isInsufficientMaterial()) return 'falta de material para dar mate';
  if (chess.isDrawByFiftyMoves()) return 'regra dos 50 lances';
  return 'repetição de posição';
}

/** A mesma posição com a vez de `color`: mostra o que esse lado faria se pudesse jogar agora. */
function withTurn(fen: string, color: Color): Chess {
  const parts = fen.split(' ');
  if (parts[1] !== color) parts[3] = '-';
  parts[1] = color;
  return new Chess(parts.join(' '));
}

/** Mate em um que `color` teria se fosse a sua vez. */
const mateThreat = (fen: string, color: Color) =>
  withTurn(fen, color)
    .moves()
    .find((san) => san.endsWith('#'));

/** Peça própria que estava atacada e sem defesa, e que o lance resolve sem sair do lugar. */
function findProtected(move: Move, before: Chess, board: Chess): string | null {
  const enemy = otherSide(move.color);
  for (const { square, type } of piecesOf(board, move.color)) {
    if (type === 'k' || square === move.to) continue;
    if (before.attackers(square, enemy).length === 0) continue;
    if (before.attackers(square, move.color).length > 0) continue;
    if (board.attackers(square, enemy).length === 0) return `Corta o ataque contra ${PIECE[type]} em ${square}.`;
    if (board.attackers(square, move.color).length > 0) {
      return `Defende ${PIECE[type]} em ${square}, que estava na mira e sem defesa.`;
    }
  }
  return null;
}

/** O que o lance faz de concreto, sempre conferido no tabuleiro; vazio quando nada se confirma. */
function describePurpose(move: Move, replyPv: string[], previous: Move | null): string {
  const enemy = otherSide(move.color);
  const before = new Chess(move.before);
  const board = new Chess(move.after);

  // Em xeque não há "ameaça evitada": o lance já é obrigado a responder.
  const threat = before.isCheck() ? undefined : mateThreat(move.before, enemy);
  if (threat && !board.moves().some((san) => san.endsWith('#'))) {
    return `Evita o xeque-mate que o adversário ameaçava com ${threat}.`;
  }
  if (isCastling(move)) return 'Roque: o rei sai do centro e a torre entra em jogo.';
  const steps = walk(move.before, [move.lan, ...replyPv], move.color);
  const balance = settledBalance(steps);
  const fork = balance && balance.last >= 2 ? findFork(steps) : null;
  if (fork) return `Acerta ${fork}.`;
  if (move.captured) {
    if (previous?.captured && previous.to === move.to) return `Recaptura em ${move.to}.`;
    const target = `${PIECE[move.captured]}${move.isEnPassant() ? ' en passant' : ` em ${move.to}`}`;
    const profit = balance ? Math.min(balance.first, balance.last) : 0;
    if (!move.isEnPassant() && before.attackers(move.to, enemy).length === 0 && profit >= VALUE[move.captured]) {
      return `Captura de graça ${target}, que estava sem defesa.`;
    }
    if (profit >= 1) return `Captura ${target} e sai no lucro.`;
    const recaptured = steps[1]?.move.captured && steps[1].move.to === move.to;
    return recaptured && balance?.first === 0
      ? `Troca peças de mesmo valor, capturando ${target}.`
      : `Captura ${target}.`;
  }
  if (move.promotion) return `Promove o peão em ${move.to}.`;
  if (before.isCheck()) return 'Sai do xeque.';

  if (move.piece !== 'k' && board.attackers(move.to, enemy).length === 0) {
    const undefended = before.attackers(move.from, move.color).length === 0;
    const threatened = before.attackers(move.from, enemy).some((square) => {
      const attacker = before.get(square);
      return undefended || (attacker && attacker.type !== 'k' && VALUE[attacker.type] < VALUE[move.piece]);
    });
    if (threatened) return `Tira ${PIECE[move.piece]} de ${move.from}, onde corria perigo.`;
  }
  const guarded = findProtected(move, before, board);
  if (guarded) return guarded;
  const mate = board.isCheck() ? undefined : mateThreat(move.after, move.color);
  if (mate) return `Ameaça xeque-mate com ${mate}.`;
  if (move.piece !== 'k' && board.attackers(move.to, enemy).length === 0) {
    const attacked = threats(move).find(({ name }) => !name.startsWith(PIECE.k));
    if (attacked) return `Ataca ${attacked.name}.`;
  }
  if ((move.piece === 'n' || move.piece === 'b') && HOME[move.color][move.piece].includes(move.from)) {
    return `Coloca ${PIECE[move.piece]} em jogo.`;
  }
  if (board.isCheck()) return 'Dá xeque.';
  if (move.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(move.to)) return 'Ocupa o centro com um peão.';
  return '';
}

export type Explanation = { comment: string; tip: string | null; motif: Motif | null };

/**
 * Texto do lance. O comentário pode citar o melhor lance; a dica nunca cita,
 * para servir de pista nos exercícios.
 */
export function explainMove(input: {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  quality: MoveQuality;
  onlyMove: boolean;
  previous: Move | null;
}): Explanation {
  const { move, before, after, quality, onlyMove, previous } = input;
  const say = (...parts: string[]) => parts.filter(Boolean).join(' ');
  if (after.score.type === 'mate' && after.score.moves === 0) {
    return { comment: 'Xeque-mate.', tip: null, motif: null };
  }
  if (onlyMove) return { comment: 'Era o único lance legal.', tip: null, motif: null };

  const bestPv = before.lines[0]?.pv ?? [];
  const bestMove = playLine(before.fen, bestPv.slice(0, 1))[0];
  const best = bestMove?.san ?? 'outro lance';
  const isError = quality !== 'best' && quality !== 'good';
  const problem = quality === 'best' ? null : findProblem(move, before, after, isError);
  const motif = problem?.motif ?? null;
  // Esses textos já dizem o melhor lance.
  const citesBest = motif === 'missedMate' || motif === 'missedMaterial' || motif === 'missedAttack';

  if (isError) {
    // Sem perda concreta para contar, o que ajuda é saber o que o melhor lance fazia.
    const purpose = bestMove && motif === 'other' ? describePurpose(bestMove, bestPv.slice(1), previous) : '';
    const reason = purpose ? `: ${purpose.charAt(0).toLowerCase()}${purpose.slice(1)}` : '.';
    return {
      comment: say(
        problem?.text ?? '',
        citesBest ? '' : `Melhor era ${best}${reason}`,
      ),
      tip: problem?.tip ?? null,
      motif: motif ?? 'other',
    };
  }
  if (after.lines.length === 0) {
    return { comment: `A partida termina empatada por ${drawReason(move.after)}.`, tip: null, motif };
  }

  const second = before.lines[1];
  const secondSan = second ? playLine(before.fen, second.pv.slice(0, 1))[0]?.san : undefined;
  const drop = second ? winPercent(before.score, move.color) - winPercent(second.score, move.color) : 0;
  const isEngineMove = before.lines[0]?.pv[0] === move.lan;
  const purpose = problem?.text ?? describePurpose(move, after.lines[0]?.pv ?? [], previous);
  let verdict = '';
  if (quality === 'good') verdict = citesBest ? '' : `${best} era um pouco melhor.`;
  else if (isEngineMove && second && secondSan && drop >= 10) {
    verdict = `Era de longe o melhor lance: a segunda opção, ${secondSan}, daria ${scoreText(second.score)}.`;
  } else if (
    before.score.type === 'mate' &&
    after.score.type === 'mate' &&
    before.score.winner === move.color &&
    after.score.moves >= before.score.moves
  ) {
    verdict = `O mate continua possível, mas ${best} era mais rápido.`;
  } else if (!purpose) verdict = isEngineMove ? 'É o lance recomendado aqui.' : `Equivale a ${best}, o lance recomendado.`;
  return { comment: say(purpose, verdict), tip: null, motif };
}

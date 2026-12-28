import { Chess } from 'chess.js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Board, type BoardArrow, type BoardMove } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { MoveInput } from '@/components/MoveInput';
import { describeMove, figurine, moveLabel } from '@/components/notation';
import { describeScore } from '@/components/score';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { judgeMove } from '@/engine';
import type { Exercise, MoveReview } from '@/types';

import { hintFor } from '../coach/hint';
import { isSolution, withoutSpoilers } from './session';

type ExerciseViewProps = {
  /** Título e progresso, no alto da coluna ao lado do tabuleiro. */
  header: ReactNode;
  exercise: Exercise;
  depth: number;
  /** Leva o foco ao enunciado, para quem veio do exercício anterior pelo teclado. */
  focusTitle: boolean;
  /** Chamado uma vez por lance avaliado, ou ao ver a resposta sem ter tentado. */
  onAttempt: (solved: boolean) => void;
  onNext: () => void;
};

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
const focusInPlace = (element: HTMLElement | null) => {
  element?.focus({ preventScroll: true });
};
const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

/** Monte com key={exercise.id}: trocar de exercício descarta tudo, inclusive a avaliação em curso. */
export function ExerciseView({
  header,
  exercise,
  depth,
  focusTitle,
  onAttempt,
  onNext,
}: ExerciseViewProps) {
  const { move, opponent, endTime, gameId } = exercise;
  const best = move.alternatives[0];
  const [judging, setJudging] = useState<{ uci: string; fenAfter: string } | null>(null);
  const [result, setResult] = useState<MoveReview | null>(null);
  const [tried, setTried] = useState(false);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [revealed, setRevealed] = useState(false);
  const [failedMove, setFailedMove] = useState<BoardMove | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  const solved = result !== null && (isSolution(result) || result.uci === best?.uci);
  const canPlay = !judging && !result && !revealed;
  const hint = best && hintLevel === 2 && canPlay ? hintFor(move.fenBefore, best.uci) : null;

  const judge = async (played: BoardMove) => {
    const { lan: uci, after: fenAfter } = new Chess(move.fenBefore).move(played);
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    setFailedMove(null);
    setResult(null);
    setJudging({ uci, fenAfter });
    try {
      // O lance da partida já foi julgado.
      const review =
        uci === move.uci ? move : await judgeMove(move.fenBefore, uci, { depth, signal });
      if (signal.aborted) return;
      setResult(review);
      setTried(true);
      onAttempt(isSolution(review) || uci === best?.uci);
    } catch {
      if (!signal.aborted) setFailedMove(played);
    }
    if (!signal.aborted) setJudging(null);
  };

  const play = (played: BoardMove) => {
    // Pelo teclado dá para tentar outro lance direto, sem passar pelo botão.
    if (judging || solved || revealed) return false;
    void judge(played);
    return true;
  };

  const reveal = () => {
    if (!tried) onAttempt(false);
    setResult(null);
    setRevealed(true);
  };

  const hideAnswers = (review: MoveReview) =>
    withoutSpoilers(
      review.comment,
      [best?.san, review.alternatives[0]?.san].filter((san) => san !== undefined),
    );

  const arrows: BoardArrow[] =
    revealed && best
      ? [squares(best.uci)]
      : canPlay && !tried && hintLevel === 0
        ? [{ ...squares(move.uci), tone: move.quality }]
        : [];
  const shownMove = judging ?? result;

  const nextActions = (
    <>
      <Button ref={focusInPlace} variant="primary" onClick={onNext}>
        Próximo
      </Button>
      <Link to={`/partida/${gameId}?lance=${move.ply}`} className={buttonClass()}>
        Ver na partida
      </Link>
    </>
  );
  const helpActions = (
    <>
      {hintLevel < 2 && (
        <Button onClick={() => setHintLevel(hintLevel === 0 && move.tip ? 1 : 2)}>
          {hintLevel === 0 ? 'Pedir dica' : 'Mais uma dica'}
        </Button>
      )}
      <Button onClick={reveal}>Ver resposta</Button>
    </>
  );

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div className="min-w-0 [--board-room:14rem] lg:w-[min(52vw,100dvh-5rem)] lg:[--board-room:4.5rem]">
        <Board
          fen={shownMove?.fenAfter ?? move.fenBefore}
          orientation={move.color}
          interactive={canPlay}
          onMove={play}
          lastMove={shownMove ? squares(shownMove.uci) : null}
          quality={result?.quality}
          arrows={arrows}
          highlights={hint ? [hint.square] : []}
        />
      </div>
      <div className="grid min-w-0 max-w-xl content-start gap-6">
        {header}
        <div className="grid gap-1">
          <h2 ref={focusTitle ? focusInPlace : undefined} tabIndex={-1} className="text-xl outline-none">
            {move.color === 'w' ? 'Brancas jogam' : 'Pretas jogam'}: ache um lance melhor
          </h2>
          <p className="text-muted">
            Você contra {opponent}, {dateFormat.format(endTime)}
          </p>
        </div>

        {failedMove ? (
          <Notice
            kind="error"
            title="Não deu para avaliar seu lance"
            action={<Button onClick={() => void judge(failedMove)}>Tentar de novo</Button>}
          >
            O motor de xadrez parou de responder. Esta tentativa não contou.
          </Notice>
        ) : judging ? (
          <CoachMessage title="Avaliando" comment="Conferindo seu lance…" pending />
        ) : result && solved ? (
          <CoachMessage
            title={`${figurine(result.san)} resolve`}
            quality={result.quality}
            comment={`${result.comment} Na partida, depois de ${move.san}: ${describeScore(move.scoreAfter)}.`}
            score={result.scoreAfter}
            actions={nextActions}
          />
        ) : result ? (
          <CoachMessage
            title={`${figurine(result.san)} ainda não`}
            quality={result.quality}
            comment={
              result.uci === move.uci
                ? `É o mesmo lance que você jogou na partida. ${hideAnswers(result)}`
                : hideAnswers(result)
            }
            tip={result.tip}
            actions={
              <>
                <Button variant="primary" onClick={() => setResult(null)}>
                  Tentar outro lance
                </Button>
                <Button onClick={reveal}>Ver resposta</Button>
              </>
            }
          />
        ) : revealed && best ? (
          <CoachMessage
            title={`A resposta era ${figurine(best.san)}`}
            comment={`${describeMove(best.san)}. Depois a partida poderia seguir assim: ${best.pvSan.join(' ')}. Este exercício continua pendente.`}
            score={best.score}
            actions={nextActions}
          />
        ) : hint ? (
          <CoachMessage title="Segunda dica" comment={hint.clue} actions={helpActions} />
        ) : hintLevel === 1 && move.tip ? (
          <CoachMessage title="Dica" comment={move.tip} actions={helpActions} />
        ) : (
          <CoachMessage
            title={`Você jogou ${moveLabel(move)}`}
            quality={move.quality}
            comment={hideAnswers(move)}
            actions={helpActions}
          />
        )}

        {!solved && !revealed && <MoveInput fen={move.fenBefore} onMove={play} />}
      </div>
    </div>
  );
}

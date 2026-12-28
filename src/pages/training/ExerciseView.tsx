import { Chess } from 'chess.js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Board, type BoardArrow, type BoardMove } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { MoveInput } from '@/components/MoveInput';
import { describeMove, figurine, moveLabel } from '@/components/notation';
import { PlayerBar } from '@/components/PlayerBar';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { evaluate, judgeMove } from '@/engine';
import { both, getLocale, t, useLang } from '@/i18n';
import type { Exercise, MoveReview } from '@/types';

import { otherColor } from '../coach/game';
import { GameTable } from '../coach/GameTable';
import { hintFor } from '../coach/hint';
import { isSolution, situation } from './session';

type ExerciseViewProps = {
  exercise: Exercise;
  username: string;
  depth: number;
  /** Leva o foco ao enunciado, para quem veio do exercício anterior pelo teclado. */
  focusTask: boolean;
  /** Progresso da rodada, ao lado dos controles. */
  timeline: ReactNode;
  /** Aviso que não depende do exercício. */
  notice: ReactNode;
  /** Chamado uma vez por lance avaliado, ou ao ver a resposta sem ter tentado. */
  onAttempt: (solved: boolean) => void;
  onNext: () => void;
};

/** `reply` é a resposta mais forte ao lance; undefined quando a partida acaba nele. */
type Result = { review: MoveReview; reply: { uci: string; san: string } | undefined };

const focusInPlace = (element: HTMLElement | null) => {
  element?.focus({ preventScroll: true });
};
const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

/** Monte com key={exercise.id}: trocar de exercício descarta tudo, inclusive a avaliação em curso. */
export function ExerciseView({
  exercise,
  username,
  depth,
  focusTask,
  timeline,
  notice,
  onAttempt,
  onNext,
}: ExerciseViewProps) {
  useLang();
  const { move, opponent, endTime, gameId } = exercise;
  const best = move.alternatives[0];
  const [judging, setJudging] = useState<{ uci: string; san: string; fenAfter: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [tried, setTried] = useState(false);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [revealed, setRevealed] = useState(false);
  const [failedMove, setFailedMove] = useState<BoardMove | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => running.current?.abort(), []);

  const isGood = (review: MoveReview) => isSolution(review) || review.uci === best?.uci;
  const solved = result !== null && isGood(result.review);
  const canPlay = !judging && !result && !revealed;
  const hint = best && hintLevel === 2 ? hintFor(move.fenBefore, best.uci) : null;

  const judge = async (played: BoardMove) => {
    const { lan: uci, san, after: fenAfter } = new Chess(move.fenBefore).move(played);
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    setFailedMove(null);
    setResult(null);
    setJudging({ uci, san, fenAfter });
    try {
      // O lance da partida já foi julgado.
      const review =
        uci === move.uci ? move : await judgeMove(move.fenBefore, uci, { depth, signal });
      const { lines } = await evaluate(fenAfter, { depth, signal }); // já em cache depois do julgamento
      if (signal.aborted) return;
      const replyUci = lines[0]?.pv[0];
      const reply = replyUci
        ? { uci: replyUci, san: new Chess(fenAfter).move(replyUci).san }
        : undefined;
      setResult({ review, reply });
      setTried(true);
      onAttempt(isGood(review));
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
    setFailedMove(null);
    setRevealed(true);
  };

  const arrows: BoardArrow[] =
    revealed && best
      ? [squares(best.uci)]
      : result && !solved && result.reply
        ? [{ ...squares(result.reply.uci), tone: 'blunder' }]
        : canPlay && !tried && hintLevel === 0
          ? [{ ...squares(move.uci), tone: move.quality }]
          : [];
  const shownMove = judging ?? result?.review;
  const date = new Date(endTime).toLocaleDateString(getLocale(), { dateStyle: 'medium' });

  /** O comentário da partida cita o melhor lance: só entra depois da resposta. */
  const recap = (
    <p className="max-w-[34rem]">
      <strong className="notation">{moveLabel(move)}</strong>, {t('na partida', 'in the game')}:{' '}
      {figurine(t(move.comment))}
    </p>
  );

  const message = () => {
    if (failedMove) {
      return (
        <Notice
          kind="error"
          title={t('Não deu para avaliar seu lance', 'Couldn’t check your move')}
          action={
            <Button onClick={() => void judge(failedMove)}>{t('Tentar de novo', 'Try again')}</Button>
          }
        >
          {t('Esta tentativa não contou.', 'This try didn’t count.')}
        </Notice>
      );
    }
    if (judging) {
      const { color, fenBefore } = move;
      return (
        <CoachMessage
          title={moveLabel({ color, fenBefore, san: judging.san })}
          comment={`${describeMove(judging.san)}.`}
          pending
        />
      );
    }
    if (result && solved) {
      const { comment, quality, scoreAfter } = result.review;
      return (
        <>
          <CoachMessage
            title={moveLabel(result.review)}
            quality={quality}
            comment={both(`Resolvido! ${comment.pt}`, `Solved! ${comment.en}`)}
            score={scoreAfter}
          />
          {recap}
        </>
      );
    }
    if (result) {
      const { review, reply } = result;
      return (
        <CoachMessage
          title={moveLabel(review)}
          quality={review.quality}
          comment={[
            review.uci === move.uci
              ? t('Foi o que você jogou na partida.', 'That’s what you played in the game.')
              : t('Ainda não.', 'Not quite.'),
            reply &&
              t(`A resposta é ${reply.san}, na seta.`, `The reply is ${reply.san}, shown by the arrow.`),
          ]
            .filter(Boolean)
            .join(' ')}
          score={review.scoreAfter}
          tip={review.tip}
        />
      );
    }
    if (revealed && best) {
      const line = best.pvSan.slice(1, 5).join(' ');
      return (
        <>
          <CoachMessage
            title={moveLabel({ color: move.color, fenBefore: move.fenBefore, san: best.san })}
            quality="best"
            comment={`${describeMove(best.san)}${line && t(`, e depois ${line}`, `, then ${line}`)}.`}
            score={best.score}
          />
          {recap}
          <p className="text-muted">
            {t('Este erro volta em outra rodada.', 'This one will come back in another round.')}
          </p>
        </>
      );
    }
    if (hint) return <CoachMessage title={t('Dica', 'Hint')} comment={hint.clue} />;
    if (hintLevel === 1 && move.tip) {
      return <CoachMessage title={t('Dica', 'Hint')} comment={move.tip} />;
    }
    return (
      <>
        <CoachMessage
          title={moveLabel(move)}
          quality={move.quality}
          score={move.scoreAfter}
          comment={`${t(situation(move))} ${t('Ache um lance mais forte.', 'Find a stronger move.')}`}
        />
        <p className="text-sm text-muted">
          {t(`Partida de ${date}`, `Game from ${date}`)}
        </p>
      </>
    );
  };

  const actions = () => {
    if (solved || revealed) {
      return (
        <>
          <Button key="next" ref={focusInPlace} variant="primary" onClick={onNext}>
            {t('Próximo', 'Next')}
          </Button>
          <Link
            to={`/partida/${gameId}?lance=${move.ply}`}
            viewTransition
            className={buttonClass('ghost')}
          >
            {t('Ver na partida', 'See it in the game')}
          </Link>
        </>
      );
    }
    return (
      <>
        {result ? (
          <Button key="retry" variant="primary" onClick={() => setResult(null)}>
            {t('Tentar outro lance', 'Try another move')}
          </Button>
        ) : (
          <Button
            key="hint"
            disabled={!canPlay || hintLevel === 2}
            onClick={() => setHintLevel(hintLevel === 0 && move.tip ? 1 : 2)}
          >
            {hintLevel === 0 ? t('Dica', 'Hint') : t('Outra dica', 'Another hint')}
          </Button>
        )}
        <Button variant="ghost" disabled={judging !== null} onClick={reveal}>
          {t('Ver resposta', 'Show answer')}
        </Button>
      </>
    );
  };

  return (
    <GameTable
      top={
        <PlayerBar color={otherColor(move.color)} name={opponent} clock={null} active={false} />
      }
      board={
        <Board
          fen={shownMove?.fenAfter ?? move.fenBefore}
          orientation={move.color}
          interactive={canPlay}
          onMove={play}
          lastMove={shownMove ? squares(shownMove.uci) : null}
          quality={result?.review.quality ?? null}
          arrows={arrows}
          highlights={hint && canPlay ? [hint.square] : []}
        />
      }
      bottom={<PlayerBar color={move.color} name={username} clock={null} active={canPlay} />}
      controls={
        <div className="grid items-center gap-x-4 gap-y-2 sm:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex gap-2 max-sm:order-last">{actions()}</div>
          {timeline}
        </div>
      }
    >
      <div className="grid min-h-0 content-start gap-4 p-4 lg:grid-rows-[minmax(0,1fr)_auto] lg:p-6">
        <div
          ref={focusTask ? focusInPlace : undefined}
          tabIndex={-1}
          className="-m-1.5 grid min-h-0 content-start gap-3 overflow-y-auto overscroll-contain p-1.5 outline-none max-lg:min-h-44"
        >
          {notice}
          {message()}
        </div>
        {!solved && !revealed && (
          <div className="max-w-[34rem]">
            <MoveInput fen={move.fenBefore} onMove={play} />
          </div>
        )}
      </div>
    </GameTable>
  );
}

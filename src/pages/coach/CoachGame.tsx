import { useQuery } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Board, type BoardArrow, type BoardMove } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { EvalBar } from '@/components/EvalBar';
import { MoveInput } from '@/components/MoveInput';
import { describeMove, moveLabel } from '@/components/notation';
import { SideMark } from '@/components/SideMark';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { gameFromPgn, getSettings, saveGame } from '@/data';
import { chooseMove, evaluate, judgeMove } from '@/engine';
import type { Color, Score } from '@/types';

import {
  canUndo,
  coachReducer,
  currentFen,
  describeOutcome,
  gameToPgn,
  newGame,
  otherColor,
  outcomeOf,
  phaseOf,
  type Outcome,
} from './game';
import { hintFor } from './hint';
import { PlayedMoves } from './PlayedMoves';
import { usePreference } from './preferences';
import { StrengthControl, useStrength } from './StrengthControl';

type CoachGameProps = { startFen: string; userColor: Color; onLeave: () => void };

function finalScore({ winner, reason }: Outcome): Score | null {
  if (reason === 'resign') return null;
  return winner ? { type: 'mate', moves: 0, winner } : { type: 'cp', value: 0 };
}

export function CoachGame({ startFen, userColor, onLeave }: CoachGameProps) {
  const navigate = useNavigate();
  const [game, dispatch] = useReducer(coachReducer, null, () =>
    newGame(startFen, userColor, Date.now()),
  );
  const [strength, setStrength] = useStrength();
  const [showBar, setShowBar] = usePreference('coach-barra', 'sim');
  const [flipped, setFlipped] = useState(false);
  // Guardar o FEN junto descarta a dica sozinha quando a posição muda.
  const [hintRequest, setHintRequest] = useState<{ fen: string; level: 1 | 2 } | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fen = currentFen(game);
  const { phase, outcome } = useMemo(
    () => ({ phase: phaseOf(game), outcome: outcomeOf(game) }),
    [game],
  );
  const last = game.moves.at(-1);
  const lastByUser = game.moves.findLast((move) => move.color === userColor);
  const review = lastByUser?.review ?? null;

  // O trabalho da engine segue a fase. Voltar, desistir, reiniciar ou sair muda a fase ou
  // desmonta a tela, e a limpeza cancela o que estava em andamento.
  useEffect(() => {
    if (engineFailed || (phase !== 'judging' && phase !== 'replying')) return;
    const controller = new AbortController();
    const { signal } = controller;
    const work = async () => {
      if (phase === 'judging' && last) {
        const judged = await judgeMove(last.fenBefore, last.uci, { signal });
        if (!signal.aborted) dispatch({ type: 'judged', fen, review: judged });
      } else {
        const uci = await chooseMove(fen, strength, signal);
        if (!signal.aborted) dispatch({ type: 'reply', fen, uci });
      }
    };
    work().catch(() => {
      if (!signal.aborted) setEngineFailed(true);
    });
    return () => controller.abort();
  }, [phase, fen, last, strength, engineFailed]);

  // Na vez do usuário: alimenta a barra e já deixa a dica pronta.
  const evaluation = useQuery({
    queryKey: ['coach-avaliacao', fen],
    queryFn: ({ signal }) => evaluate(fen, { signal }),
    enabled: phase === 'user',
    staleTime: Infinity,
    networkMode: 'always',
  });
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    networkMode: 'always',
  });

  const hintLevel = phase === 'user' && hintRequest?.fen === fen ? hintRequest.level : null;
  const bestUci = evaluation.data?.lines[0]?.pv[0];
  const hint = useMemo(() => (bestUci ? hintFor(fen, bestUci) : null), [fen, bestUci]);
  const shownHint = hintLevel ? hint : null;

  const play = (move: BoardMove) => {
    if (phase !== 'user') return false;
    dispatch({ type: 'play', move });
    return true;
  };

  const analyze = async () => {
    try {
      const saved = gameFromPgn(gameToPgn(game, settings.data?.username ?? null));
      await saveGame(saved);
      await navigate(`/partida/${saved.id}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Tente de novo.');
    }
  };

  const better = phase === 'warning' ? review?.alternatives[0] : undefined;
  const arrows: BoardArrow[] = better
    ? [{ from: better.uci.slice(0, 2), to: better.uci.slice(2, 4) }]
    : shownHint && hintLevel === 2
      ? [{ from: shownHint.square, to: shownHint.to }]
      : [];
  const score =
    (outcome && finalScore(outcome)) ??
    (phase === 'user' ? evaluation.data?.score : undefined) ??
    review?.scoreAfter ??
    null;
  const orientation = flipped ? otherColor(userColor) : userColor;
  const inCheck = phase === 'user' && new Chess(fen).inCheck();

  const status = {
    user: `${last ? `O coach jogou: ${describeMove(last.san).toLowerCase()}. ` : ''}Sua vez.${inCheck ? ' Seu rei está em xeque.' : ''}`,
    judging: 'O coach está avaliando seu lance…',
    warning: 'O coach parou antes de responder.',
    replying: 'O coach está pensando…',
    over: 'A partida acabou.',
  }[phase];

  const board = (
    <Board
      fen={fen}
      orientation={orientation}
      interactive={phase === 'user'}
      onMove={play}
      lastMove={last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null}
      quality={last === lastByUser ? review?.quality : null}
      arrows={arrows}
      highlights={shownHint ? [shownHint.square] : []}
    />
  );

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <h1 className="sr-only">Partida contra o coach</h1>
      <div className="grid min-w-0 content-start gap-3 [--board-room:14rem] lg:w-[min(52vw,100dvh-6rem)] lg:[--board-room:7.5rem]">
        {showBar === 'sim' ? (
          <div className="board-stage">
            <EvalBar score={score} orientation={orientation} />
            {board}
          </div>
        ) : (
          board
        )}
        <div className="flex gap-1 *:flex-auto">
          <Button
            className="px-2!"
            disabled={phase !== 'user' || hintLevel !== null}
            onClick={() => setHintRequest({ fen, level: 1 })}
          >
            Pedir dica
          </Button>
          <Button
            className="px-2!"
            disabled={!canUndo(game)}
            onClick={() => {
              setEngineFailed(false);
              dispatch({ type: 'undo' });
            }}
          >
            Voltar lance
          </Button>
          <Button className="px-2!" onClick={() => setFlipped(!flipped)}>
            Virar tabuleiro
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 max-w-xl content-start gap-6">
        <p role="status" className="flex items-center gap-2 font-semibold">
          <SideMark color={userColor} />
          {engineFailed ? 'O coach parou de responder.' : status}
        </p>

        {engineFailed ? (
          <Notice
            kind="error"
            title="O coach travou"
            action={<Button onClick={() => setEngineFailed(false)}>Tentar de novo</Button>}
          >
            O motor de xadrez parou de responder. Sua partida continua como estava.
          </Notice>
        ) : outcome ? (
          <CoachMessage
            title={describeOutcome(outcome, game).title}
            comment={describeOutcome(outcome, game).text}
            actions={
              <>
                {game.moves.length > 0 && (
                  <Button variant="primary" onClick={() => void analyze()}>
                    Analisar esta partida
                  </Button>
                )}
                <Button
                  onClick={() => dispatch({ type: 'restart', startedAt: Date.now() })}
                >
                  Jogar de novo
                </Button>
                {outcome.reason === 'resign' && (
                  <Button onClick={() => dispatch({ type: 'resume' })}>Continuar a partida</Button>
                )}
              </>
            }
          />
        ) : hintLevel && evaluation.isError ? (
          <Notice
            kind="error"
            title="A dica não saiu"
            action={<Button onClick={() => void evaluation.refetch()}>Tentar de novo</Button>}
          >
            O motor de xadrez parou de responder.
          </Notice>
        ) : hintLevel ? (
          <CoachMessage
            title={hintLevel === 2 && hint ? moveLabel({ color: userColor, san: hint.san, fenBefore: fen }) : 'Dica'}
            comment={
              !hint ? 'Procurando uma dica…' : hintLevel === 2 ? hint.answer : hint.clue
            }
            pending={!hint}
            actions={
              hint &&
              hintLevel === 1 && (
                <Button onClick={() => setHintRequest({ fen, level: 2 })}>Mostrar o lance</Button>
              )
            }
          />
        ) : phase === 'judging' && last ? (
          <CoachMessage title={moveLabel(last)} comment="Conferindo este lance…" pending />
        ) : lastByUser && review ? (
          <CoachMessage
            title={moveLabel(lastByUser)}
            quality={review.quality}
            comment={review.comment}
            score={phase === 'warning' ? review.scoreAfter : null}
            tip={review.tip}
            actions={
              phase === 'warning' && (
                <>
                  <Button variant="primary" onClick={() => dispatch({ type: 'undo' })}>
                    Voltar o lance
                  </Button>
                  <Button onClick={() => dispatch({ type: 'accept' })}>Seguir assim</Button>
                </>
              )
            }
          />
        ) : (
          <CoachMessage
            title={`Você joga de ${userColor === 'w' ? 'brancas' : 'pretas'}`}
            comment="Arraste uma peça ou clique nela e depois na casa de destino. Se ficar em dúvida, peça uma dica."
          />
        )}

        {saveError && (
          <Notice kind="error" title="Não deu para salvar a partida">
            {saveError}
          </Notice>
        )}

        {/* Sem `disabled` enquanto o coach pensa: desativar o campo tiraria o foco de quem joga pelo teclado. */}
        {outcome === null && <MoveInput fen={fen} onMove={play} />}

        {game.moves.length > 0 && (
          <section className="grid gap-2">
            <h2 className="text-lg">Lances</h2>
            <PlayedMoves moves={game.moves} />
          </section>
        )}

        <details className="border-t border-line pt-3">
          <summary className="min-h-11 content-center font-semibold">Opções da partida</summary>
          <div className="grid gap-5 pt-3">
            <StrengthControl value={strength} onChange={setStrength} />
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={showBar === 'sim'}
                onChange={(event) => setShowBar(event.target.checked ? 'sim' : 'nao')}
                className="size-5 accent-ivory"
              />
              Mostrar a barra de quem está melhor
            </label>
            <div className="flex flex-wrap gap-2">
              <Button disabled={phase === 'over'} onClick={() => dispatch({ type: 'resign' })}>
                Desistir
              </Button>
              <Button
                onClick={() => {
                  setEngineFailed(false);
                  dispatch({ type: 'restart', startedAt: Date.now() });
                }}
              >
                Recomeçar
              </Button>
              <Button onClick={onLeave}>Trocar de cor ou posição</Button>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}

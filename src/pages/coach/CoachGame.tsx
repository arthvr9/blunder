import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import { useEffect, useEffectEvent, useMemo, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Board, type BoardArrow, type BoardMove } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { EvalBar } from '@/components/EvalBar';
import { MoveInput } from '@/components/MoveInput';
import { MoveList } from '@/components/MoveList';
import { MoveNavigator } from '@/components/MoveNavigator';
import { describeMove, moveLabel } from '@/components/notation';
import { PlayerBar } from '@/components/PlayerBar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { gameFromPgn, getSettings, saveGame } from '@/data';
import { chooseMove, evaluate, judgeMove } from '@/engine';
import { both, errorText, t, useLang, type Localized } from '@/i18n';
import type { Color, Score } from '@/types';

import { FlipButton } from './FlipButton';
import {
  canUndo,
  coachReducer,
  currentFen,
  describeOutcome,
  gameToPgn,
  otherColor,
  outcomeOf,
  pauseBeforeReply,
  phaseOf,
  type CoachAction,
  type CoachGame as SavedGame,
  type Outcome,
} from './game';
import { GameOptions } from './GameOptions';
import { GameTable } from './GameTable';
import { hintFor } from './hint';
import { lineNote, lineOf, nextInLine } from './lines';
import { usePreference } from './preferences';
import { strengthName, useStrength } from './StrengthControl';
import { useThinking } from './useThinking';

type CoachGameProps = {
  /** Partida nova ou a que estava guardada. */
  saved: SavedGame;
  /** Recebe a partida a cada mudança; null quando ela acaba. */
  onSave: (game: SavedGame | null) => void;
  onRestart: () => void;
  onLeave: () => void;
};

const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

function finalScore({ winner, reason }: Outcome): Score | null {
  if (reason === 'resign' || (reason === 'time' && winner)) return null;
  return winner ? { type: 'mate', moves: 0, winner } : { type: 'cp', value: 0 };
}

export function CoachGame({ saved, onSave, onRestart, onLeave }: CoachGameProps) {
  useLang();
  const navigate = useNavigate();
  const [game, dispatch] = useReducer(coachReducer, saved);
  const { userColor, clock } = game;
  const [strength, setStrength] = useStrength();
  const [showBar, setShowBar] = usePreference('coach-barra', 'sim');
  const [flipped, setFlipped] = useState(false);
  const [options, setOptions] = useState(false);
  // Guardar o FEN junto descarta a dica sozinha quando a posição muda.
  const [hintRequest, setHintRequest] = useState<{ fen: string; level: 1 | 2 } | null>(null);
  // Lance antigo aberto na lista. Vale só enquanto a partida não anda.
  const [lookBack, setLookBack] = useState<{ ply: number; total: number } | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  const [saveError, setSaveError] = useState<Localized | null>(null);

  const fen = currentFen(game);
  const { phase, outcome } = useMemo(
    () => ({ phase: phaseOf(game), outcome: outcomeOf(game) }),
    [game],
  );
  const last = game.moves.at(-1);
  const pause = pauseBeforeReply(game);
  const nextSan = nextInLine(game);
  const lineMove = useMemo(
    () => (nextSan ? new Chess(fen).move(nextSan).lan : null),
    [fen, nextSan],
  );
  const lastByUser = game.moves.findLast((move) => move.color === userColor);
  const review = lastByUser?.review ?? null;

  // O relógio do usuário só corre na vez dele: não corre com o coach avaliando, avisando ou jogando.
  const thinking = useThinking(phase === 'user' && clock ? clock.left[userColor] : null, fen, () =>
    dispatch({ type: 'spend', ms: Infinity }),
  );
  /** Desconta o tempo pensado até aqui. Vem antes de toda ação. Devolve false se o tempo acabou. */
  const spend = (): boolean => {
    const ms = thinking.take();
    dispatch({ type: 'spend', ms });
    return !clock || ms < clock.left[userColor];
  };

  const store = useEffectEvent((ms: number) =>
    onSave(outcome ? null : coachReducer(game, { type: 'spend', ms })),
  );
  // Também a cada segundo pensado: fechar a página no meio do lance não devolve o tempo gasto.
  useEffect(() => store(thinking.elapsed()), [game, thinking.seconds]);
  useEffect(() => {
    // Voltar pelo navegador pode trazer a página congelada: recarrega a partida guardada.
    const back = (event: PageTransitionEvent) => event.persisted && location.reload();
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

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
        const start = performance.now();
        const choose = async () => {
          const uci = lineMove ?? (await chooseMove(fen, strength, signal));
          return { uci, ms: performance.now() - start };
        };
        const [{ uci, ms }] = await Promise.all([
          choose(),
          new Promise((resolve) => setTimeout(resolve, pause)),
        ]);
        if (signal.aborted) return;
        dispatch({ type: 'spend', ms }); // a pausa é para a pessoa ler: não sai do relógio do coach
        dispatch({ type: 'reply', fen, uci });
      }
    };
    work().catch(() => {
      if (!signal.aborted) setEngineFailed(true);
    });
    return () => controller.abort();
  }, [phase, fen, last, pause, strength, engineFailed, lineMove]);

  const total = game.moves.length;
  const ply = lookBack?.total === total ? lookBack.ply : total;
  const live = ply === total;
  const shown = game.moves[ply - 1];
  const shownFen = shown?.fenAfter ?? game.startFen;

  // Na vez do usuário: alimenta a barra e já deixa a dica pronta. Olhando para trás, só a barra.
  const evaluation = useQuery({
    queryKey: ['coach-avaliacao', shownFen],
    queryFn: ({ signal }) => evaluate(shownFen, { signal }),
    enabled: phase === 'user' || !live,
    placeholderData: keepPreviousData, // a barra não volta ao meio enquanto o lance é julgado
    staleTime: Infinity,
    networkMode: 'always',
  });
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    networkMode: 'always',
  });
  const fresh = evaluation.isPlaceholderData ? undefined : evaluation.data;

  const hintLevel = live && phase === 'user' && hintRequest?.fen === fen ? hintRequest.level : null;
  const bestUci = live ? (lineMove ?? fresh?.lines[0]?.pv[0]) : undefined;
  const hint = useMemo(() => (bestUci ? hintFor(fen, bestUci) : null), [fen, bestUci]);
  const shownHint = hintLevel ? hint : null;

  const act = (action: CoachAction) => {
    setEngineFailed(false);
    setOptions(false);
    setLookBack(null);
    spend();
    dispatch(action);
  };
  const play = (move: BoardMove) => {
    if (phase !== 'user') return false;
    setLookBack(null);
    if (!spend()) return false;
    dispatch({ type: 'play', move });
    return true;
  };
  const go = (next: number) => setLookBack({ ply: next, total });

  const analyze = async () => {
    try {
      const saved = gameFromPgn(gameToPgn(game, settings.data?.username ?? null));
      await saveGame(saved);
      await navigate(`/partida/${saved.id}`, { viewTransition: true });
    } catch (error) {
      setSaveError(errorText(error));
    }
  };

  const better = live && phase === 'warning' ? review?.alternatives[0] : undefined;
  const arrows: BoardArrow[] = better
    ? [squares(better.uci)]
    : shownHint && hintLevel === 2
      ? [{ from: shownHint.square, to: shownHint.to }]
      : [];
  const score =
    (live && outcome && finalScore(outcome)) ||
    (fresh?.score ?? shown?.review?.scoreAfter ?? evaluation.data?.score ?? null);
  const orientation = flipped ? otherColor(userColor) : userColor;
  const inCheck = phase === 'user' && new Chess(fen).inCheck();
  const listed = useMemo(
    () =>
      game.moves.map(({ color, san, fenBefore, review: judged }, index) => ({
        ply: index + 1,
        color,
        san,
        fenBefore,
        quality: judged?.quality,
      })),
    [game.moves],
  );

  const status = {
    user: [
      last && `Coach: ${describeMove(last.san).toLowerCase()}.`,
      inCheck && t('Seu rei está em xeque.', 'Your king is in check.'),
      t('Sua vez.', 'Your move.'),
    ]
      .filter(Boolean)
      .join(' '),
    judging: t('O coach está olhando seu lance.', 'The coach is looking at your move.'),
    warning: t('O coach espera você decidir.', 'The coach is waiting for you to decide.'),
    replying: t('O coach já vai jogar.', 'The coach is about to move.'),
    over: '',
  }[phase];

  const player = (color: Color) => {
    const isUser = color === userColor;
    const active = !outcome && new Chess(shownFen).turn() === color;
    return (
      <PlayerBar
        color={color}
        name={isUser ? (settings.data?.username ?? t('Você', 'You')) : 'Coach'}
        clock={
          clock &&
          (isUser ? (thinking.seconds ?? clock.left[color] / 1000) : clock.left[color] / 1000)
        }
        active={active}
      >
        {!isUser && <span className="truncate text-muted">{strengthName(strength)}</span>}
      </PlayerBar>
    );
  };

  const note = lineNote(game);
  const line = lineOf(game.line);

  const message = () => {
    if (!live) {
      return (
        <CoachMessage
          title={shown ? moveLabel(shown) : t('Começo da partida', 'Start of the game')}
          quality={shown?.review?.quality ?? null}
          comment={shown ? (shown.review?.comment ?? `${describeMove(shown.san)}.`) : ''}
          score={fresh?.score ?? null}
          tip={shown?.review?.tip ?? null}
          actions={
            <Button onClick={() => setLookBack(null)}>
              {t('Voltar à partida', 'Back to the game')}
            </Button>
          }
        />
      );
    }
    if (engineFailed) {
      return (
        <Notice
          kind="error"
          title={t('O coach travou', 'The coach froze')}
          action={
            <Button onClick={() => setEngineFailed(false)}>
              {t('Tentar de novo', 'Try again')}
            </Button>
          }
        >
          {t('Sua partida continua como estava.', 'Your game is still right where it was.')}
        </Notice>
      );
    }
    if (outcome) {
      const { title, text } = describeOutcome(outcome, game);
      return <CoachMessage title={t(title)} comment={text} />;
    }
    if (hintLevel && !hint && evaluation.isError) {
      return (
        <Notice
          kind="error"
          title={t('A dica não saiu', 'Couldn’t get a hint')}
          action={
            <Button onClick={() => void evaluation.refetch()}>
              {t('Tentar de novo', 'Try again')}
            </Button>
          }
        />
      );
    }
    if (hintLevel) {
      return (
        <CoachMessage
          title={
            hintLevel === 2 && hint
              ? moveLabel({ color: userColor, san: hint.san, fenBefore: fen })
              : t('Dica', 'Hint')
          }
          comment={
            !hint
              ? t('Procurando uma dica.', 'Looking for a hint.')
              : hintLevel === 2
                ? `${describeMove(hint.san)}.`
                : hint.clue
          }
          pending={!hint}
        />
      );
    }
    if (phase === 'judging' && last) {
      return (
        <CoachMessage title={moveLabel(last)} comment={`${describeMove(last.san)}.`} pending />
      );
    }
    if (lastByUser && review) {
      return (
        <CoachMessage
          title={moveLabel(lastByUser)}
          quality={review.quality}
          comment={
            note
              ? both(`${review.comment.pt} ${note.pt}`, `${review.comment.en} ${note.en}`)
              : review.comment
          }
          score={review.scoreAfter}
          tip={review.tip}
        />
      );
    }
    return (
      <CoachMessage
        title={
          userColor === 'w'
            ? t('Você joga de brancas', 'You’re playing white')
            : t('Você joga de pretas', 'You’re playing black')
        }
        comment={
          line
            ? t(
                `Abertura do treino: ${line.name.pt}. O coach segue a linha com você. Não lembra o lance? Peça uma dica.`,
                `Opening practice: ${line.name.en}. The coach follows the line with you. Forgot the move? Ask for a hint.`,
              )
            : t(
                'Arraste a peça, ou toque nela e depois na casa. Na dúvida, peça uma dica.',
                'Drag a piece, or tap it and then a square. Not sure? Ask for a hint.',
              )
        }
      />
    );
  };

  // A decisão da vez fica sempre no mesmo lugar, logo abaixo do tabuleiro.
  const actions = () => {
    if (outcome) {
      return (
        <>
          {total > 0 && (
            <Button variant="primary" onClick={() => void analyze()}>
              {t('Analisar esta partida', 'Analyze this game')}
            </Button>
          )}
          <Button onClick={onRestart}>{t('Jogar de novo', 'Play again')}</Button>
          {outcome.reason === 'resign' || outcome.reason === 'time' ? (
            <Button variant="ghost" onClick={() => act({ type: 'resume' })}>
              {outcome.reason === 'time'
                ? t('Continuar sem relógio', 'Keep playing, no clock')
                : t('Continuar a partida', 'Keep playing')}
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => act({ type: 'undo' })}>
              {t('Voltar lance', 'Take back')}
            </Button>
          )}
        </>
      );
    }
    if (phase === 'warning') {
      return (
        <>
          <Button variant="primary" className="max-sm:px-3!" onClick={() => act({ type: 'undo' })}>
            {t('Voltar o lance', 'Take it back')}
          </Button>
          <Button className="max-sm:px-3!" onClick={() => act({ type: 'accept' })}>
            {t('Seguir assim', 'Keep it')}
          </Button>
        </>
      );
    }
    return (
      <>
        <Button
          disabled={phase !== 'user' || hintLevel === 2}
          onClick={() => {
            setLookBack(null);
            setHintRequest({ fen, level: hintLevel ? 2 : 1 });
          }}
        >
          {hintLevel ? t('Mostrar o lance', 'Show the move') : t('Dica', 'Hint')}
        </Button>
        <Button disabled={!canUndo(game)} onClick={() => act({ type: 'undo' })}>
          {t('Voltar lance', 'Take back')}
        </Button>
      </>
    );
  };

  return (
    <>
      <h1 className="sr-only">{t('Partida contra o coach', 'Game against the coach')}</h1>
      <GameTable
        bar={showBar === 'sim' && <EvalBar score={score} orientation={orientation} />}
        board={
          <Board
            fen={shownFen}
            orientation={orientation}
            interactive={live && phase === 'user'}
            onMove={play}
            lastMove={shown ? squares(shown.uci) : null}
            quality={shown?.review?.quality ?? null}
            arrows={arrows}
            highlights={shownHint ? [shownHint.square] : []}
          />
        }
        top={player(otherColor(orientation))}
        bottom={
          <div className="flex items-center">
            <div className="min-w-0 flex-1">{player(orientation)}</div>
            <FlipButton onClick={() => setFlipped(!flipped)} />
          </div>
        }
        controls={
          <div className="flex flex-wrap gap-2">
            <div className="w-[13.5rem] max-sm:hidden">
              <MoveNavigator ply={ply} total={total} onChange={go} />
            </div>
            {actions()}
            <Button variant="ghost" className="ml-auto" onClick={() => setOptions(true)}>
              {t('Opções', 'Options')}
            </Button>
          </div>
        }
      >
        <div className="grid min-h-0 lg:grid-cols-[minmax(0,1fr)_clamp(12.25rem,18vw,17rem)]">
          <div className="grid min-h-0 content-start gap-4 p-4 lg:grid-rows-[minmax(0,1fr)_auto] lg:pr-3">
            <div className="-m-1.5 min-h-0 overflow-y-auto overscroll-contain p-1.5 max-lg:min-h-44">
              {message()}
              {saveError && (
                <Notice
                  kind="error"
                  title={t('Não deu para salvar a partida', 'Couldn’t save the game')}
                >
                  {t(saveError)}
                </Notice>
              )}
            </div>
            {!outcome && (
              <div className="grid gap-3">
                <p role="status" className="font-semibold">
                  {!engineFailed && status}
                </p>
                {/* Sem `disabled` enquanto o coach pensa: desativar o campo tiraria o foco de quem joga pelo teclado. */}
                <MoveInput fen={fen} onMove={play} />
              </div>
            )}
          </div>
          <section
            aria-label={t('Lances', 'Moves')}
            className="min-h-0 border-line py-2 pr-1 pl-2 max-lg:h-64 max-lg:border-t lg:border-l"
          >
            <MoveList
              moves={listed}
              currentPly={ply}
              onSelectPly={go}
              startLabel={t('Começo', 'Start')}
            />
          </section>
        </div>
      </GameTable>
      <GameOptions
        open={options}
        onClose={() => setOptions(false)}
        strength={strength}
        onStrength={setStrength}
        showBar={showBar === 'sim'}
        onShowBar={(show) => setShowBar(show ? 'sim' : 'nao')}
        onRestart={onRestart}
        onLeave={onLeave}
        onResign={outcome ? undefined : () => act({ type: 'resign' })}
      />
    </>
  );
}

import { useLayoutEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { t, useLang } from '@/i18n';

import { CoachGame } from './coach/CoachGame';
import { CoachSetup } from './coach/CoachSetup';
import { canUndo, describeOutcome, newGame, outcomeOf, readFen } from './coach/game';
import { begin, loadSession, saveSession, type Session, type Setup } from './coach/session';

/** Partida pedida pelo endereço, em "Jogar daqui contra o coach": /coach?fen=…&cor=w */
function readRequest(
  params: URLSearchParams,
): Setup | { kind: 'error' | 'info'; title: string; text: string } | null {
  const fenParam = params.get('fen');
  if (fenParam === null) return null;
  const position = readFen(fenParam);
  if ('error' in position) {
    return {
      kind: 'error',
      title: t('Esta posição não vale', 'This position isn’t valid'),
      text: t(position.error),
    };
  }
  const asked = params.get('cor');
  const turn = position.fen.includes(' w ') ? 'w' : 'b';
  const color = asked === 'w' || asked === 'b' ? asked : turn;
  const game = newGame(position.fen, color, 0);
  const outcome = outcomeOf(game);
  if (outcome) {
    return {
      kind: 'info',
      title: t('Nesta posição a partida já acabou', 'The game is already over here'),
      text: `${t(describeOutcome(outcome, game).title)}.`,
    };
  }
  return { startFen: position.fen, color, time: null, line: null };
}

function CoachContent() {
  useLang();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // `round` recomeça a tela do zero a cada partida nova.
  const [{ session, round }, setCurrent] = useState(() => ({ session: loadSession(), round: 0 }));
  const open = (next: Session | null) => {
    saveSession(next);
    setCurrent({ session: next, round: round + 1 });
  };

  const request = readRequest(params);
  const wanted = request && 'startFen' in request ? request : null;
  const isWanted =
    session?.game.startFen === wanted?.startFen && session?.game.userColor === wanted?.color;
  // Só pergunta antes de trocar uma partida em que a pessoa já jogou.
  const conflict = wanted !== null && !isWanted && session !== null && canUndo(session.game);
  const settled = wanted !== null && !conflict;
  // Aberta a partida, o endereço vira /coach: recarregar continua de onde parou.
  useLayoutEffect(() => {
    if (!settled) return;
    if (!isWanted) open(begin(wanted));
    void navigate('/coach', { replace: true });
  }, [settled]);

  if (request && !wanted && 'title' in request) {
    return (
      <div className="pt-6">
        <h1 className="sr-only">Coach</h1>
        <Notice
          kind={request.kind}
          title={request.title}
          action={
            <Link to="/coach" viewTransition className={buttonClass('primary')}>
              {t('Ir para o coach', 'Go to the coach')}
            </Link>
          }
        >
          {request.text}
        </Notice>
      </div>
    );
  }
  if (conflict) {
    return (
      <div className="pt-6">
        <h1 className="sr-only">Coach</h1>
        <Notice
          kind="info"
          title={t('Você tem uma partida em andamento', 'You have a game in progress')}
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/coach" viewTransition className={buttonClass('primary')}>
                {t('Continuar aquela partida', 'Keep playing that one')}
              </Link>
              <Button onClick={() => open(begin(wanted))}>
                {t('Jogar desta posição', 'Play from this position')}
              </Button>
            </div>
          }
        >
          {t(
            'O coach guarda uma partida por vez. Começar outra apaga a que está aberta.',
            'The coach keeps one game at a time. Starting another one deletes the open game.',
          )}
        </Notice>
      </div>
    );
  }
  if (!session) return wanted ? null : <CoachSetup onStart={(setup) => open(begin(setup))} />;
  return (
    <CoachGame
      key={round}
      saved={session.game}
      onSave={(game) => saveSession(game && { ...session, game })}
      onRestart={() => open(begin(session.setup))}
      onLeave={() => open(null)}
    />
  );
}

export function CoachPage() {
  return (
    <>
      <title>Coach | Blunder</title>
      <CoachContent />
    </>
  );
}

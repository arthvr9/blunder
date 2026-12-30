import { DEFAULT_POSITION } from 'chess.js';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { t, useLang } from '@/i18n';
import type { Color } from '@/types';

import { CoachGame } from './coach/CoachGame';
import { CoachSetup, type ColorChoice } from './coach/CoachSetup';
import { describeOutcome, newGame, outcomeOf, readFen } from './coach/game';

const draw = (choice: ColorChoice): Color =>
  choice === 'sorteio' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;

function CoachContent() {
  useLang();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // `round` recomeça a tela do zero. No sorteio, cada partida nova sorteia de novo.
  const [setup, setSetup] = useState<{ choice: ColorChoice; color: Color } | null>(null);
  const [round, setRound] = useState(0);
  const start = (choice: ColorChoice) => {
    setSetup({ choice, color: draw(choice) });
    setRound(round + 1);
  };
  const fenParam = params.get('fen');

  if (fenParam === null) {
    if (!setup) return <CoachSetup onStart={start} />;
    return (
      <CoachGame
        key={round}
        startFen={DEFAULT_POSITION}
        userColor={setup.color}
        onRestart={() => start(setup.choice)}
        onLeave={() => setSetup(null)}
      />
    );
  }

  const newGameLink = (
    <Link to="/coach" viewTransition className={buttonClass('primary')}>
      {t('Começar uma partida nova', 'Start a new game')}
    </Link>
  );
  const position = readFen(fenParam);
  if ('error' in position) {
    return (
      <div className="pt-6">
        <h1 className="sr-only">Coach</h1>
        <Notice kind="error" title={t('Esta posição não vale', 'This position isn’t valid')} action={newGameLink}>
          {t(position.error)}
        </Notice>
      </div>
    );
  }
  const asked = params.get('cor');
  const userColor = asked === 'w' || asked === 'b' ? asked : position.fen.includes(' w ') ? 'w' : 'b';
  const game = newGame(position.fen, userColor, 0);
  const outcome = outcomeOf(game);
  if (outcome) {
    return (
      <div className="pt-6">
        <h1 className="sr-only">Coach</h1>
        <Notice
          kind="info"
          title={t('Nesta posição a partida já acabou', 'The game is already over here')}
          action={newGameLink}
        >
          {t(describeOutcome(outcome, game).title)}.
        </Notice>
      </div>
    );
  }
  return (
    <CoachGame
      key={`${position.fen} ${userColor} ${round}`}
      startFen={position.fen}
      userColor={userColor}
      onRestart={() => setRound(round + 1)}
      onLeave={() => void navigate('/coach', { viewTransition: true })}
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

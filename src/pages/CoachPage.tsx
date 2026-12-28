import { DEFAULT_POSITION } from 'chess.js';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import type { Color } from '@/types';

import { CoachGame } from './coach/CoachGame';
import { CoachSetup } from './coach/CoachSetup';
import { describeOutcome, newGame, outcomeOf, readFen } from './coach/game';

function CoachContent() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [color, setColor] = useState<Color | null>(null);
  const fenParam = params.get('fen');

  if (fenParam === null) {
    if (!color) return <CoachSetup onStart={setColor} />;
    return (
      <CoachGame startFen={DEFAULT_POSITION} userColor={color} onLeave={() => setColor(null)} />
    );
  }

  const newGameLink = (
    <Link to="/coach" className={buttonClass()}>
      Começar uma partida nova
    </Link>
  );
  const start = readFen(fenParam);
  if ('error' in start) {
    return (
      <div className="grid gap-6">
        <h1 className="text-2xl">Coach</h1>
        <Notice kind="error" title="Posição inválida" action={newGameLink}>
          {start.error}
        </Notice>
      </div>
    );
  }
  const asked = params.get('cor');
  const userColor = asked === 'w' || asked === 'b' ? asked : start.fen.includes(' w ') ? 'w' : 'b';
  const game = newGame(start.fen, userColor, 0);
  const outcome = outcomeOf(game);
  if (outcome) {
    return (
      <div className="grid gap-6">
        <h1 className="text-2xl">Coach</h1>
        <Notice kind="info" title="Nesta posição a partida já acabou" action={newGameLink}>
          {describeOutcome(outcome, game).title}.
        </Notice>
      </div>
    );
  }
  return (
    <CoachGame
      key={`${start.fen} ${userColor}`}
      startFen={start.fen}
      userColor={userColor}
      onLeave={() => void navigate('/coach')}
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

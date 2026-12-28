import { DEFAULT_POSITION } from 'chess.js';

import { Board } from '@/components/Board';
import { SideMark } from '@/components/SideMark';
import { Button } from '@/components/ui/Button';
import type { Color } from '@/types';

import { usePreference } from './preferences';
import { StrengthControl, useStrength } from './StrengthControl';

const COLORS: { value: string; label: string; marks: Color[] }[] = [
  { value: 'w', label: 'Brancas', marks: ['w'] },
  { value: 'b', label: 'Pretas', marks: ['b'] },
  { value: 'sorteio', label: 'Sorteio', marks: ['w', 'b'] },
];

export function CoachSetup({ onStart }: { onStart: (color: Color) => void }) {
  const [color, setColor] = usePreference('coach-cor', 'w');
  const [strength, setStrength] = useStrength();

  return (
    <div className="grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div className="hidden [--board-room:4.5rem] lg:block lg:w-[min(52vw,100dvh-5rem)]">
        <Board fen={DEFAULT_POSITION} orientation={color === 'b' ? 'b' : 'w'} />
      </div>
      <form
        className="grid max-w-xl content-start gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (color === 'w' || color === 'b') onStart(color);
          else onStart(Math.random() < 0.5 ? 'w' : 'b');
        }}
      >
        <div className="grid gap-2">
          <h1 className="text-2xl">Jogue contra o coach</h1>
          <p className="text-muted">
            O coach comenta cada lance seu. Se você errar feio, ele para, explica e deixa você voltar
            atrás.
          </p>
        </div>
        <fieldset>
          <legend className="mb-1.5 font-semibold">Você joga de</legend>
          <div className="grid grid-cols-3 gap-2">
            {COLORS.map(({ value, label, marks }) => (
              <label
                key={value}
                className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-md border border-edge px-2 font-semibold hover:bg-raised has-checked:border-ivory has-checked:bg-ivory has-checked:text-ebony has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="cor"
                  value={value}
                  checked={color === value}
                  onChange={() => setColor(value)}
                  className="sr-only"
                />
                <span className="flex gap-0.5 rounded-sm bg-board-dark p-1">
                  {marks.map((mark) => (
                    <SideMark key={mark} color={mark} />
                  ))}
                </span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <StrengthControl value={strength} onChange={setStrength} />
        <Button type="submit" variant="primary" className="justify-self-start px-8">
          Começar partida
        </Button>
      </form>
    </div>
  );
}

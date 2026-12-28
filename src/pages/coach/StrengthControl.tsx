import { useId } from 'react';

import { usePreference } from './preferences';

const LEVELS: [number, string][] = [
  [2400, 'Nível de mestre'],
  [2000, 'Muito forte'],
  [1600, 'Forte'],
  [1200, 'Experiente'],
  [800, 'Intermediário'],
  [400, 'Casual'],
  [0, 'Iniciante'],
];

const nameOf = (strength: number) => LEVELS.find(([from]) => strength >= from)?.[1] ?? '';

export function useStrength(): [number, (value: string) => void] {
  const [stored, setStored] = usePreference('coach-forca', '200');
  const strength = Number(stored);
  return [strength >= 100 && strength <= 2800 ? strength : 200, setStored];
}

type StrengthControlProps = { value: number; onChange: (value: string) => void };

export function StrengthControl({ value, onChange }: StrengthControlProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <label htmlFor={id} className="font-semibold">
          Força do coach
        </label>
        <output htmlFor={id}>
          {nameOf(value)} <span className="text-muted tabular-nums">({value})</span>
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={100}
        max={2800}
        step={100}
        value={value}
        aria-valuetext={`${nameOf(value)}, ${value}`}
        aria-describedby={`${id}-note`}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full cursor-pointer accent-ivory"
      />
      <div aria-hidden className="-mt-2 flex justify-between text-sm text-muted">
        <span>Mais fraco</span>
        <span>Mais forte</span>
      </div>
      <p id={`${id}-note`} className="text-sm text-muted">
        É uma força aproximada. O número não equivale ao rating do chess.com.
      </p>
    </div>
  );
}

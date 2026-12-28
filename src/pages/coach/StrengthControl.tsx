import { useId } from 'react';

import { both, t, useLang, type Localized } from '@/i18n';

import { usePreference } from './preferences';

const LEVELS: [number, Localized][] = [
  [2400, both('Mestre', 'Master')],
  [2000, both('Muito forte', 'Very strong')],
  [1600, both('Forte', 'Strong')],
  [1200, both('Experiente', 'Experienced')],
  [800, both('Intermediário', 'Intermediate')],
  [400, both('Casual', 'Casual')],
  [0, both('Iniciante', 'Beginner')],
];

/** "Iniciante (200)" */
export function strengthName(strength: number): string {
  const level = LEVELS.find(([from]) => strength >= from);
  return level ? `${t(level[1])} (${strength})` : String(strength);
}

export function useStrength(): [number, (value: string) => void] {
  const [stored, setStored] = usePreference('coach-forca', '200');
  const strength = Number(stored);
  return [strength >= 100 && strength <= 2800 ? strength : 200, setStored];
}

type StrengthControlProps = { value: number; onChange: (value: string) => void };

export function StrengthControl({ value, onChange }: StrengthControlProps) {
  useLang();
  const id = useId();
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <label htmlFor={id} className="font-semibold">
          {t('Força do coach', 'Coach strength')}
        </label>
        <output htmlFor={id}>{strengthName(value)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={100}
        max={2800}
        step={100}
        value={value}
        aria-valuetext={strengthName(value)}
        aria-describedby={`${id}-note`}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full cursor-pointer accent-ink"
      />
      <p id={`${id}-note`} className="text-sm text-muted">
        {t(
          'É aproximada, e não bate com o rating do chess.com.',
          'It’s approximate and doesn’t match chess.com ratings.',
        )}
      </p>
    </div>
  );
}

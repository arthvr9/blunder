import type { ReactNode } from 'react';

import { t, useLang } from '@/i18n';
import type { Color } from '@/types';

import { SideMark } from './SideMark';

type PlayerBarProps = {
  color: Color;
  name: string;
  /** Tempo que sobrava no relógio, em segundos. */
  clock: number | null;
  /** É a vez deste lado: o relógio dele acende, como no relógio de xadrez. */
  active: boolean;
  children?: ReactNode;
};

function clockText(seconds: number): string {
  const total = Math.floor(seconds);
  const [hours, minutes] = [Math.floor(total / 3600), Math.floor(total / 60) % 60];
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** Quem está deste lado do tabuleiro, com o relógio. */
export function PlayerBar({ color, name, clock, active, children }: PlayerBarProps) {
  useLang();
  return (
    <div className="flex h-8 items-center gap-2 text-sm">
      <SideMark color={color} />
      <span className="truncate font-semibold">{name}</span>
      {children}
      {(clock !== null || active) && (
        <span
          className={`notation ml-auto rounded-sm px-2 leading-6 font-semibold ${active ? 'bg-ivory text-ebony' : 'text-muted'}`}
        >
          {clock !== null && <span className="sr-only">{t('Relógio: ', 'Clock: ')}</span>}
          {clock === null ? t('joga', 'to move') : clockText(clock)}
        </span>
      )}
    </div>
  );
}

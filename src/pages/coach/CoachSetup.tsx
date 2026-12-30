import { useQuery } from '@tanstack/react-query';
import { DEFAULT_POSITION } from 'chess.js';
import { useId } from 'react';

import { Board } from '@/components/Board';
import { EvalBar } from '@/components/EvalBar';
import { Piece } from '@/components/Piece';
import { PlayerBar } from '@/components/PlayerBar';
import { Button } from '@/components/ui/Button';
import { getSettings } from '@/data';
import { t, useLang } from '@/i18n';
import type { Color } from '@/types';

import { otherColor } from './game';
import { GameTable } from './GameTable';
import { usePreference } from './preferences';
import { StrengthControl, strengthName, useStrength } from './StrengthControl';

export type ColorChoice = Color | 'sorteio';

export function CoachSetup({ onStart }: { onStart: (choice: ColorChoice) => void }) {
  useLang();
  const formId = useId();
  const [color, setColor] = usePreference('coach-cor', 'w');
  const [strength, setStrength] = useStrength();
  const [showBar] = usePreference('coach-barra', 'sim');
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings, networkMode: 'always' });
  const side: Color = color === 'b' ? 'b' : 'w';
  const options: { value: string; label: string; kings: Color[] }[] = [
    { value: 'w', label: t('Brancas', 'White'), kings: ['w'] },
    { value: 'b', label: t('Pretas', 'Black'), kings: ['b'] },
    { value: 'sorteio', label: t('Sorteio', 'Random'), kings: ['w', 'b'] },
  ];

  return (
    <GameTable
      // Mesma geometria da partida: ao começar, só a planilha muda.
      bar={showBar === 'sim' && <EvalBar score={{ type: 'cp', value: 0 }} orientation={side} />}
      top={
        <PlayerBar color={otherColor(side)} name="Coach" clock={null} active={false}>
          <span className="text-muted">{strengthName(strength)}</span>
        </PlayerBar>
      }
      board={<Board fen={DEFAULT_POSITION} orientation={side} />}
      bottom={
        <PlayerBar
          color={side}
          name={settings.data?.username ?? t('Você', 'You')}
          clock={null}
          active={false}
        >
          {color === 'sorteio' && (
            <span className="text-muted">{t('cor sorteada ao começar', 'color drawn at the start')}</span>
          )}
        </PlayerBar>
      }
      controls={
        <div className="flex">
          <Button type="submit" form={formId} variant="primary" className="px-8! max-sm:flex-1 lg:ml-auto">
            {t('Começar partida', 'Start game')}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="grid max-w-[36rem] content-start gap-8 p-4 lg:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          onStart(color === 'w' || color === 'b' ? color : 'sorteio');
        }}
      >
        <div className="grid gap-3">
          <h1 className="text-xl">{t('Jogue contra o coach', 'Play the coach')}</h1>
          <p>
            {t(
              'Ele comenta cada lance seu. Se você errar feio, ele para, explica e deixa você voltar atrás.',
              'It comments on every move you make. If you blunder, it stops, explains why and lets you take it back.',
            )}
          </p>
        </div>
        <fieldset>
          <legend className="mb-1.5 font-semibold">{t('Você joga de', 'You play')}</legend>
          <div className="grid max-w-96 grid-cols-3 gap-1">
            {options.map(({ value, label, kings }) => (
              <label
                key={value}
                className="grid cursor-pointer grid-cols-[minmax(0,1fr)] justify-items-center gap-1 rounded-md p-1 pb-1.5 font-semibold hover:bg-raised has-checked:bg-ink has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="cor"
                  value={value}
                  checked={color === value}
                  onChange={() => setColor(value)}
                  className="sr-only"
                />
                <span className="flex h-20 w-full justify-center rounded-sm bg-board-dark p-1.5">
                  {kings.map((king) => (
                    <Piece
                      key={king}
                      color={king}
                      type="k"
                      className={kings.length > 1 ? 'h-full min-w-0 not-first:-ml-5' : 'h-full'}
                    />
                  ))}
                </span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <StrengthControl value={strength} onChange={setStrength} />
      </form>
    </GameTable>
  );
}

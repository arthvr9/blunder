import { useQuery } from '@tanstack/react-query';
import { DEFAULT_POSITION } from 'chess.js';
import { useId } from 'react';

import { Board } from '@/components/Board';
import { EvalBar } from '@/components/EvalBar';
import { Piece } from '@/components/Piece';
import { PlayerBar } from '@/components/PlayerBar';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { getSettings } from '@/data';
import { t, useLang } from '@/i18n';
import type { Color } from '@/types';

import { otherColor, type TimeControl } from './game';
import { GameTable } from './GameTable';
import { LINES, lineOf } from './lines';
import { usePreference } from './preferences';
import type { Setup } from './session';
import { StrengthControl, strengthName, useStrength } from './StrengthControl';

// Id guardado na preferência: "base+acréscimo", em minutos e segundos.
const TIMES = ['3+2', '5+0', '10+0', '15+10'];

function timeOf(id: string): TimeControl | null {
  if (!TIMES.includes(id)) return null;
  const [minutes = 0, increment = 0] = id.split('+').map(Number);
  return { base: minutes * 60, increment };
}

/** "3 min + 2 s por lance" */
function timeLabel(id: string): string {
  const [minutes, increment] = id.split('+');
  return increment === '0'
    ? `${minutes} min`
    : `${minutes} min + ${increment} s ${t('por lance', 'per move')}`;
}

export function CoachSetup({ onStart }: { onStart: (setup: Setup) => void }) {
  useLang();
  const formId = useId();
  const [color, setColor] = usePreference('coach-cor', 'w');
  const [strength, setStrength] = useStrength();
  const [line, setLine] = usePreference('coach-abertura', '');
  const [timeId, setTimeId] = usePreference('coach-tempo', '');
  const time = timeOf(timeId);
  const [showBar] = usePreference('coach-barra', 'sim');
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: getSettings,
    networkMode: 'always',
  });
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
        <PlayerBar color={otherColor(side)} name="Coach" clock={time && time.base} active={false}>
          <span className="text-muted">{strengthName(strength)}</span>
        </PlayerBar>
      }
      board={<Board fen={DEFAULT_POSITION} orientation={side} />}
      bottom={
        <PlayerBar
          color={side}
          name={settings.data?.username ?? t('Você', 'You')}
          clock={time && time.base}
          active={false}
        >
          {color === 'sorteio' && (
            <span className="text-muted">
              {t('cor sorteada ao começar', 'color drawn at the start')}
            </span>
          )}
        </PlayerBar>
      }
      controls={
        <div className="flex">
          <Button
            type="submit"
            form={formId}
            variant="primary"
            className="px-8! max-sm:flex-1 lg:ml-auto"
          >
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
          onStart({
            startFen: DEFAULT_POSITION,
            color: color === 'w' || color === 'b' ? color : 'sorteio',
            time,
            line: lineOf(line)?.id ?? null,
          });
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t('Abertura', 'Opening')}
            value={lineOf(line)?.id ?? ''}
            options={[
              { value: '', label: t('Livre', 'Any') },
              ...LINES.map(({ id, name }) => ({ value: id, label: t(name) })),
            ]}
            onChange={(event) => setLine(event.target.value)}
          />
          <Select
            label={t('Relógio', 'Clock')}
            value={time ? timeId : ''}
            options={[
              { value: '', label: t('Sem relógio', 'No clock') },
              ...TIMES.map((id) => ({ value: id, label: timeLabel(id) })),
            ]}
            onChange={(event) => setTimeId(event.target.value)}
          />
        </div>
        <StrengthControl value={strength} onChange={setStrength} />
      </form>
    </GameTable>
  );
}

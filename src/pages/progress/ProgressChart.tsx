import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { getLocale, t, useLang } from '@/i18n';

import { movingAverage, type Played } from './stats';

type Metric = 'rating' | 'accuracy';

const SHOWN = 60;
const AVERAGE = 5;

const day = (time: number) =>
  new Date(time).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
const opponentOf = ({ game, side }: Played) => (side === 'w' ? game.black : game.white).username;
const resultOf = ({ points }: Played) =>
  points === 1
    ? t('vitória', 'win')
    : points === 0
      ? t('derrota', 'loss')
      : points === null
        ? t('sem resultado', 'no result')
        : t('empate', 'draw');

/** Limites redondos com uns 3 ou 4 degraus entre eles. */
function scaleFor(values: number[], metric: Metric) {
  const step =
    metric === 'accuracy' ? 20 : Math.max(...values) - Math.min(...values) > 1200 ? 500 : 250;
  const low = Math.floor(Math.min(...values) / step) * step;
  const high = Math.max(low + step, Math.ceil(Math.max(...values) / step) * step);
  const ticks = Array.from({ length: (high - low) / step + 1 }, (_, i) => low + i * step);
  return { low, high, ticks };
}

/** Cada ponto é uma partida e abre a análise dela; a linha é a média das últimas 5. */
export function ProgressChart({ played }: { played: Played[] }) {
  useLang();
  const name = useId();
  const [metric, setMetric] = useState<Metric>('rating');
  const [active, setActive] = useState<number | null>(null);
  const games = played
    .filter(({ rating }) => metric === 'accuracy' || rating !== null)
    .slice(0, SHOWN)
    .reverse();
  const values = games.map(({ rating, accuracy }) =>
    metric === 'rating' ? (rating ?? 0) : accuracy,
  );
  const text = (value: number) =>
    metric === 'rating' ? String(Math.round(value)) : `${Math.round(value)}%`;
  const options: { value: Metric; label: string }[] = [
    { value: 'rating', label: t('Rating estimado', 'Estimated rating') },
    { value: 'accuracy', label: t('Precisão', 'Accuracy') },
  ];

  const average = movingAverage(values, AVERAGE);
  const { low, high, ticks } = scaleFor(values.length > 0 ? values : [0], metric);
  const x = (i: number) => (games.length === 1 ? 50 : (i / (games.length - 1)) * 100);
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100;
  const current = active === null ? undefined : games[active];
  const [first, latest] = [games[0], games.at(-1)];

  return (
    <section className="grid gap-3" aria-label={t('Evolução', 'Over time')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div
          role="radiogroup"
          aria-label={t('O que mostrar', 'What to show')}
          className="flex gap-1"
        >
          {options.map(({ value, label }) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center rounded-md px-3 font-semibold text-muted hover:text-ink has-checked:bg-ink has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
            >
              <input
                type="radio"
                name={name}
                checked={metric === value}
                onChange={() => {
                  setMetric(value);
                  setActive(null);
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        <p aria-hidden className="flex items-center gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-ink" />
            {t('uma partida', 'one game')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-ink" />
            {t(`média de ${AVERAGE}`, `average of ${AVERAGE}`)}
          </span>
        </p>
      </div>
      {games.length === 0 ? (
        <p className="text-muted">
          {t(
            'As partidas analisadas são curtas demais para estimar rating.',
            'The analyzed games are too short to estimate a rating.',
          )}
        </p>
      ) : (
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] grid-rows-[15rem_auto] gap-x-2">
          <div aria-hidden className="relative text-right text-xs text-muted">
            {ticks.map((tick) => (
              <span
                key={tick}
                className="notation absolute right-0 -translate-y-1/2"
                style={{ top: `${y(tick)}%` }}
              >
                {text(tick)}
              </span>
            ))}
          </div>
          <div className="relative mx-3">
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-visible fill-none"
            >
              {ticks.map((tick) => (
                <path
                  key={tick}
                  d={`M-1 ${y(tick)}H101`}
                  className="stroke-line"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path
                d={average.map((value, i) => `${i ? 'L' : 'M'}${x(i)} ${y(value)}`).join('')}
                className="stroke-ink stroke-2 [stroke-linejoin:round]"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <ol>
              {games.map((one, i) => (
                <li key={one.game.id} className="contents">
                  <Link
                    to={`/partida/${one.game.id}`}
                    viewTransition
                    aria-label={`${day(one.game.endTime)}, ${resultOf(one)} ${t('contra', 'vs.')} ${opponentOf(one)}: ${text(values[i] ?? 0)}`}
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="group absolute grid size-6 -translate-1/2 place-items-center rounded-full"
                    style={{ left: `${x(i)}%`, top: `${y(values[i] ?? 0)}%` }}
                  >
                    <span className="size-2.5 rounded-full border-2 border-ink bg-ground transition-transform duration-100 group-hover:scale-140 group-hover:bg-ink" />
                  </Link>
                </li>
              ))}
            </ol>
            {current && active !== null && (
              <p
                aria-hidden
                className="pointer-events-none absolute z-10 grid -translate-x-1/2 -translate-y-full rounded-sm bg-ebony px-2.5 py-1 text-sm whitespace-nowrap text-ivory"
                style={{
                  left: `clamp(4.5rem, ${x(active)}%, 100% - 4.5rem)`,
                  top: `calc(${y(values[active] ?? 0)}% - 0.9rem)`,
                }}
              >
                <strong className="notation">{text(values[active] ?? 0)}</strong>
                <span>
                  {resultOf(current)} {t('contra', 'vs.')} {opponentOf(current)}
                </span>
                <span>{day(current.game.endTime)}</span>
              </p>
            )}
          </div>
          <p aria-hidden className="col-start-2 mx-3 flex justify-between pt-3 text-xs text-muted">
            {first && <span>{day(first.game.endTime)}</span>}
            {latest && latest !== first && <span>{day(latest.game.endTime)}</span>}
          </p>
        </div>
      )}
    </section>
  );
}

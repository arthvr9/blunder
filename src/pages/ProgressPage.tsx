import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { SideMark } from '@/components/SideMark';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getSettings, listReviewedGames } from '@/data';
import { getLocale, t, useLang } from '@/i18n';

import { ProgressChart } from './progress/ProgressChart';
import {
  byColor,
  byOpening,
  habits,
  MOTIF_NAME,
  playedBy,
  type Played,
  type Tally,
} from './progress/stats';

const FEW_GAMES = 10;
const ROWS = 6;

/** Partidas, aproveitamento e precisão, na mesma ordem em todas as linhas. */
function TallyTable({
  head,
  rows,
}: {
  head: string;
  rows: { key: string; name: ReactNode; record: Tally }[];
}) {
  const percent = (value: number) => `${Math.round(value)}%`;
  return (
    <table className="w-full text-right">
      <thead className="text-xs text-muted">
        <tr>
          <th scope="col" className="pb-1 text-left font-normal">
            {head}
          </th>
          <th scope="col" className="w-18 pb-1 font-normal">
            {t('Partidas', 'Games')}
          </th>
          <th
            scope="col"
            className="w-18 pb-1 font-normal"
            title={t(
              'Vitória vale 1 ponto e empate, meio',
              'A win is worth 1 point and a draw half a point',
            )}
          >
            {t('Pontos', 'Score')}
          </th>
          <th scope="col" className="w-18 pb-1 font-normal">
            {t('Precisão', 'Accuracy')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, name, record }) => (
          <tr key={key} className="border-t border-line">
            <th scope="row" className="py-2 text-left font-semibold wrap-anywhere">
              {name}
            </th>
            <td className="notation">{record.games}</td>
            <td className="notation font-bold">{percent((record.points / record.games) * 100)}</td>
            <td className="notation">{percent(record.accuracy)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Habits({ played }: { played: Played[] }) {
  const list = habits(played).slice(0, ROWS);
  if (list.length === 0) {
    return (
      <p className="text-muted">
        {t('Nenhum erro grave até aqui.', 'No serious mistakes so far.')}
      </p>
    );
  }
  return (
    <ol className="grid gap-1">
      {list.map(({ motif, games, times, latest }) => (
        <li key={motif}>
          <Link
            to={`/partida/${latest.gameId}?lance=${latest.ply}`}
            viewTransition
            className="group -mx-2 grid gap-1.5 rounded-sm px-2 py-2 -outline-offset-2 hover:bg-raised"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{t(MOTIF_NAME[motif])}</span>
              <span className="shrink-0 text-sm text-muted">
                {times === 1
                  ? t('1 vez', 'once')
                  : t(
                      `${times} vezes em ${games} ${games === 1 ? 'partida' : 'partidas'}`,
                      `${times} times in ${games} ${games === 1 ? 'game' : 'games'}`,
                    )}
              </span>
            </span>
            <span aria-hidden className="h-2 bg-line">
              <span
                className="block h-full rounded-r-md bg-ink"
                style={{ width: `${(games / played.length) * 100}%` }}
              />
            </span>
            <span className="text-sm text-muted underline decoration-edge underline-offset-4 group-hover:text-ink">
              {t('Ver o mais recente', 'See the latest one')}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function Progress({ played }: { played: Played[] }) {
  const [allOpenings, setAllOpenings] = useState(false);
  const openings = byOpening(played);
  const colors = byColor(played);
  const since = new Date(played.at(-1)?.game.endTime ?? 0).toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return (
    <div className="grid gap-6 pt-2">
      <div className="grid gap-1">
        <h1 className="text-2xl">{t('Seu progresso', 'Your progress')}</h1>
        <p className="text-muted">
          {played.length === 1
            ? t('Com 1 partida analisada.', 'From 1 analyzed game.')
            : t(
                `Com ${played.length} partidas analisadas, desde ${since}.`,
                `From ${played.length} analyzed games, since ${since}.`,
              )}{' '}
          {played.length < FEW_GAMES && (
            <Link
              to="/"
              viewTransition
              className="text-ink underline decoration-edge underline-offset-4"
            >
              {t('Analise mais para um retrato melhor.', 'Analyze more for a better picture.')}
            </Link>
          )}
        </p>
      </div>
      <ProgressChart played={played} />
      <div className="sheet grid gap-x-12 gap-y-10 p-4 sm:p-6 lg:grid-cols-2">
        <section className="grid content-start gap-3">
          <h2 className="text-lg">{t('Seus erros mais comuns', 'Your most common mistakes')}</h2>
          <Habits played={played} />
        </section>
        <div className="grid content-start gap-10">
          {colors.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg">{t('Brancas e pretas', 'White and black')}</h2>
              <TallyTable
                head={t('Cor', 'Color')}
                rows={colors.map(({ color, record }) => ({
                  key: color,
                  name: (
                    <span className="flex items-center gap-2">
                      <SideMark color={color} />
                      {color === 'w' ? t('Brancas', 'White') : t('Pretas', 'Black')}
                    </span>
                  ),
                  record,
                }))}
              />
            </section>
          )}
          {openings.length > 0 && (
            <section className="grid justify-items-start gap-3">
              <h2 className="text-lg">{t('Aberturas', 'Openings')}</h2>
              <TallyTable
                head={t('Abertura', 'Opening')}
                rows={(allOpenings ? openings : openings.slice(0, ROWS)).map(
                  ({ name, record }) => ({ key: name, name, record }),
                )}
              />
              {openings.length > ROWS && (
                <Button variant="ghost" onClick={() => setAllOpenings(!allOpenings)}>
                  {allOpenings
                    ? t('Mostrar menos', 'Show fewer')
                    : t(`Mostrar todas (${openings.length})`, `Show all (${openings.length})`)}
                </Button>
              )}
            </section>
          )}
        </div>
      </div>
      <p className="max-w-prose text-sm text-muted">
        {t(
          'O rating de uma única partida varia bastante. Olhe a linha da média, não cada ponto. Partidas contra o coach não entram aqui.',
          'The estimated rating of a single game swings a lot. Look at the average line, not at each dot. Games against the coach don’t count here.',
        )}
      </p>
    </div>
  );
}

export function ProgressPage() {
  useLang();
  const networkMode = 'always';
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings, networkMode });
  const reviewed = useQuery({ queryKey: ['reviewed'], queryFn: listReviewedGames, networkMode });
  const title = <title>{`${t('Progresso', 'Progress')} | Blunder`}</title>;
  if (settings.isError || reviewed.isError) {
    return (
      <div className="pt-6">
        {title}
        <Notice
          kind="error"
          title={t('Não deu para abrir os dados salvos', 'Couldn’t open your saved data')}
        >
          {t(
            'O navegador bloqueou o armazenamento. Uma janela anônima pode causar isso.',
            'The browser blocked storage. A private window can cause this.',
          )}
        </Notice>
      </div>
    );
  }
  if (!settings.data || !reviewed.data) return title;
  const played = playedBy(settings.data.username, reviewed.data);
  if (played.length > 0) {
    return (
      <>
        {title}
        <Progress played={played} />
      </>
    );
  }
  return (
    <div className="pt-6">
      {title}
      <h1 className="sr-only">{t('Seu progresso', 'Your progress')}</h1>
      <Notice
        kind="empty"
        title={t(
          'Seu progresso começa na primeira análise',
          'Your progress starts with one analysis',
        )}
        action={
          <Link to="/" viewTransition className={buttonClass('primary')}>
            {settings.data.username
              ? t('Analisar minhas partidas', 'Analyze my games')
              : t('Ir para Partidas', 'Go to Games')}
          </Link>
        }
      >
        {t(
          'Analise algumas partidas suas do chess.com. Aqui aparecem sua evolução, os erros que mais se repetem e como você vai em cada abertura.',
          'Analyze a few of your chess.com games. This page will show how you’re doing over time, the mistakes you repeat and how each opening goes.',
        )}
      </Notice>
    </div>
  );
}

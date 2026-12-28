import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { moveLabel } from '@/components/notation';
import { QualityMark } from '@/components/QualityMark';
import { t, useLang } from '@/i18n';
import type { Exercise } from '@/types';

type RoundSummaryProps = {
  round: Exercise[];
  results: Record<string, boolean>;
  /** Quantos erros ainda faltam, contando os de fora da rodada. */
  left: number;
  actions: ReactNode;
};

/** Fim da rodada: o placar e a lista, para rever na partida o que ainda não saiu. */
export function RoundSummary({ round, results, left, actions }: RoundSummaryProps) {
  useLang();
  const solved = round.filter(({ id }) => results[id]).length;
  return (
    <div className="grid max-w-[40rem] grid-cols-[minmax(0,1fr)] gap-10 pt-6">
      <div className="grid gap-3">
        <h2 className="text-2xl">
          {t(`Você acertou ${solved} de ${round.length}`, `You got ${solved} of ${round.length}`)}
        </h2>
        <p className="text-muted">
          {left === 0
            ? t('Não sobrou nenhum erro para resolver.', 'No mistakes left to solve.')
            : left === 1
              ? t('Falta 1 erro para resolver.', '1 mistake left to solve.')
              : t(`Faltam ${left} erros para resolver.`, `${left} mistakes left to solve.`)}
        </p>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      <ol className="sheet p-2" aria-label={t('Exercícios da rodada', 'Exercises in this round')}>
        {round.map(({ id, gameId, opponent, move }) => (
          <li key={id} className="not-first:border-t not-first:border-line">
            <Link
              to={`/partida/${gameId}?lance=${move.ply}`}
              viewTransition
              className="flex min-h-11 items-center gap-3 rounded-sm px-2 -outline-offset-2 hover:bg-raised"
            >
              <span className="notation w-24 shrink-0 font-bold">{moveLabel(move)}</span>
              <QualityMark quality={move.quality} />
              <span className="min-w-0 flex-1 truncate text-sm text-muted">
                {t('contra', 'vs.')} {opponent}
              </span>
              <span className={`text-sm ${results[id] ? 'font-semibold' : 'text-muted'}`}>
                {results[id] ? t('Resolvido', 'Solved') : t('Pendente', 'To do')}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

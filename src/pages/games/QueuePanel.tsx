import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Progress } from '@/components/ui/Progress';
import { t, useLang } from '@/i18n';
import type { Game } from '@/types';

import { enqueue, useAnalysisQueue } from '../review/queue';

const versus = (game: Game) => `${game.white.username} × ${game.black.username}`;

/** O que a fila está fazendo e o que falhou nela. */
export function QueuePanel({ depth }: { depth: number }) {
  useLang();
  const { jobs, finished, errors } = useAnalysisQueue();
  const [job] = jobs;
  const total = jobs.length + finished;
  const failed = Object.values(errors);
  return (
    <>
      {job && (
        <section
          aria-label={t('Análise em andamento', 'Analysis in progress')}
          className="grid gap-1.5"
        >
          <Progress
            label={
              total > 1
                ? t(`Partida ${finished + 1} de ${total}`, `Game ${finished + 1} of ${total}`)
                : t('Analisando', 'Analyzing')
            }
            done={job.done}
            total={job.total}
          />
          <p className="truncate text-sm text-muted">{versus(job.game)}</p>
          <p className="text-sm text-muted">
            {t(
              'Pode usar as outras telas, só não feche esta aba.',
              'Feel free to use the other screens, just keep this tab open.',
            )}
          </p>
        </section>
      )}
      {failed.length > 0 && (
        <Notice
          kind="error"
          title={
            failed.length === 1
              ? t('Uma análise falhou', 'One analysis failed')
              : t(`${failed.length} análises falharam`, `${failed.length} analyses failed`)
          }
          action={
            <Button
              onClick={() =>
                enqueue(
                  failed.map(({ game }) => game),
                  depth,
                )
              }
            >
              {t('Tentar de novo', 'Try again')}
            </Button>
          }
        >
          <ul className="grid gap-1 text-sm">
            {failed.map(({ game, message }) => (
              <li key={game.id}>
                {versus(game)}: {t(message)}
              </li>
            ))}
          </ul>
        </Notice>
      )}
    </>
  );
}

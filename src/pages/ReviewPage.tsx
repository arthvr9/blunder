import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getGame, getReview, getSettings } from '@/data';
import { t, useLang } from '@/i18n';

import { ReviewScreen } from './review/ReviewScreen';

export function ReviewPage() {
  useLang();
  const { id = '' } = useParams();
  // Tudo aqui é local: funciona também sem internet.
  const networkMode = 'always';
  const game = useQuery({ queryKey: ['game', id], queryFn: () => getGame(id), networkMode });
  const review = useQuery({ queryKey: ['review', id], queryFn: () => getReview(id), networkMode });
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings, networkMode });

  if (game.data && review.data !== undefined && settings.data) {
    return (
      <ReviewScreen key={id} game={game.data} review={review.data} settings={settings.data} />
    );
  }

  const failed = game.isError || review.isError || settings.isError;
  if (!failed && game.data !== null) {
    return <title>{`${t('Análise', 'Analysis')} | Blunder`}</title>;
  }

  const title = failed
    ? t('Não deu para abrir a partida', 'Couldn’t open the game')
    : t('Esta partida não está aqui', 'This game isn’t here');
  return (
    <div className="pt-6">
      <title>{`${title} | Blunder`}</title>
      <h1 className="sr-only">{t('Análise da partida', 'Game analysis')}</h1>
      <Notice
        kind="error"
        title={title}
        action={
          <Link to="/" className={buttonClass()}>
            {t('Voltar para Partidas', 'Back to Games')}
          </Link>
        }
      >
        {failed
          ? t(
              'O navegador não deixou ler os dados salvos. Uma janela anônima pode causar isso.',
              'The browser blocked your saved data. A private window can cause this.',
            )
          : t(
              'As partidas ficam salvas só no navegador em que foram abertas. Abra pela lista ou cole o PGN de novo.',
              'Games are saved only in the browser that opened them. Open it from the list or paste the PGN again.',
            )}
      </Notice>
    </div>
  );
}

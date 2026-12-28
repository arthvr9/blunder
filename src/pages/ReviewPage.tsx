import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getGame, getReview, getSettings } from '@/data';

import { ReviewScreen } from './review/ReviewScreen';

export function ReviewPage() {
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
  if (!failed && game.data !== null) return <title>Análise | Blunder</title>;
  return (
    <>
      <title>Partida não encontrada | Blunder</title>
      <h1 className="sr-only">Análise da partida</h1>
      <Notice
        kind="error"
        title={failed ? 'Não foi possível abrir a partida' : 'Partida não encontrada'}
        action={
          <Link to="/" className={buttonClass()}>
            Voltar para Partidas
          </Link>
        }
      >
        {failed
          ? 'O navegador não deixou ler os dados salvos. Uma janela anônima pode causar isso.'
          : 'Ela não está salva neste navegador. Abra a partida pela lista ou cole o PGN de novo.'}
      </Notice>
    </>
  );
}

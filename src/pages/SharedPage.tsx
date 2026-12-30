import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getGame, saveGame } from '@/data';
import { decodeShare, sameMoves } from '@/data/share';
import { errorText, t, useLang, type Localized } from '@/i18n';

/** Guarda a partida do link neste navegador, sem tocar nas que já estão aqui, e devolve o endereço. */
async function openShared(hash: string) {
  const { game, ply, sameAs } = await decodeShare(hash);
  const own = sameAs ? await getGame(sameAs) : null;
  const mine = own && sameMoves(own, game) ? own : await getGame(game.id);
  if (!mine) await saveGame(game);
  return { game: mine ?? game, ply };
}

export function SharedPage() {
  useLang();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [error, setError] = useState<Localized | null>(null);

  useEffect(() => {
    let gone = false;
    setError(null);
    openShared(hash).then(
      ({ game, ply }) => {
        if (gone) return;
        client.setQueryData(['game', game.id], game);
        void navigate(`/partida/${game.id}${ply ? `?lance=${ply}` : ''}`, { replace: true });
      },
      (problem: unknown) => !gone && setError(errorText(problem)),
    );
    return () => {
      gone = true;
    };
  }, [hash]);

  const title = error
    ? t('Este link não abriu', 'This link didn’t open')
    : t('Abrindo a partida', 'Opening the game');
  return (
    <div className="pt-6">
      <title>{`${title} | Blunder`}</title>
      <h1 className="sr-only">{t('Partida compartilhada', 'Shared game')}</h1>
      {error ? (
        <Notice
          kind="error"
          title={title}
          action={
            <Link to="/" className={buttonClass()}>
              {t('Ir para Partidas', 'Go to Games')}
            </Link>
          }
        >
          {t(error)}
        </Notice>
      ) : (
        <Notice kind="loading" title={title} />
      )}
    </div>
  );
}

import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { t, useLang } from '@/i18n';

import { buttonClass } from './ui/Button';
import { Notice } from './ui/Notice';

export function RouteError() {
  useLang();
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound
    ? t('Esta página não existe', 'This page doesn’t exist')
    : t('Esta tela parou de funcionar', 'This screen crashed');
  return (
    <main className="p-6">
      <title>{`${title} | Blunder`}</title>
      <Notice
        kind="error"
        title={title}
        action={
          // Link comum: recarrega o app e limpa o estado que causou o erro.
          <a href="/" className={buttonClass()}>
            {t('Ir para Partidas', 'Go to Games')}
          </a>
        }
      >
        {error instanceof Error ? error.message : t('O endereço pode estar errado.', 'The address may be wrong.')}
      </Notice>
    </main>
  );
}

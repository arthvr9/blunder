import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { buttonClass } from './ui/Button';
import { Notice } from './ui/Notice';

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? 'Esta página não existe' : 'Esta tela parou de funcionar';
  return (
    <main className="p-6">
      <title>{`${title} | Blunder`}</title>
      <Notice
        kind="error"
        title={title}
        action={
          // Link comum: recarrega o app e limpa o estado que causou o erro.
          <a href="/" className={buttonClass()}>
            Ir para Partidas
          </a>
        }
      >
        {error instanceof Error ? error.message : 'O endereço pode estar errado.'}
      </Notice>
    </main>
  );
}

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createApp } from './app';

const port = Number(process.env.PORT) || 3001;
const dist =
  process.env.NODE_ENV === 'production'
    ? fileURLToPath(new URL('../dist', import.meta.url))
    : undefined;

if (dist && !existsSync(dist)) {
  console.warn(`A pasta ${dist} não existe. Rode "npm run build" para compilar o front.`);
}

// No contêiner precisa ser 0.0.0.0; fora dele, só esta máquina alcança.
const host = process.env.HOST || '127.0.0.1';

createApp(dist).listen(port, host, (error) => {
  if (error) {
    console.error(`Não foi possível abrir a porta ${port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Servidor em http://${host}:${port}`);
});

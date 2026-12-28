import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';

import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';

import { both, type Localized } from '../src/i18n';

import { getGames, getMonths, HttpError } from './chesscom';

// Entram numa URL externa: só estes caracteres passam.
const username = z.string().regex(/^[A-Za-z0-9_-]{1,50}$/).toLowerCase();
const month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/);

function valid(schema: z.ZodType<string>, value: string, message: Localized): string {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, message);
  return parsed.data;
}
const validUser = (value: string) =>
  valid(username, value, both('Nome de usuário inválido. Use só letras, números, "_" e "-".', 'Invalid username. Use only letters, numbers, "_" and "-".'));

const onError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.text });
  } else if (error instanceof URIError) {
    res.status(400).json({ error: both('Endereço inválido.', 'Invalid address.') });
  } else {
    console.error(error);
    res.status(500).json({ error: both('Erro interno do servidor.', 'Internal server error.') });
  }
};

/** `dist`: pasta do front compilado, só em produção. */
export function createApp(dist?: string) {
  const app = express();
  app.disable('x-powered-by');
  // O IP de quem visita chega pelo Caddy, que roda na mesma máquina ou na rede do Docker.
  app.set('trust proxy', ['loopback', 'uniquelocal']);

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: both('Muitas buscas seguidas. Espere um minuto e tente de novo.', 'Too many searches in a row. Wait a minute and try again.') },
    }),
  );

  app.get('/api/players/:username/months', async (req, res) => {
    res.json({ months: await getMonths(validUser(req.params.username)) });
  });
  app.get('/api/players/:username/games/:month', async (req, res) => {
    const user = validUser(req.params.username);
    res.json(await getGames(user, valid(month, req.params.month, both('Mês inválido. Use o formato AAAA-MM.', 'Invalid month. Use the YYYY-MM format.'))));
  });
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: both('Rota não encontrada.', 'Route not found.') });
  });

  if (dist) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res, next) => {
      if (extname(req.path)) return next(); // arquivo que não existe é 404, não index.html
      if (!existsSync(join(dist, 'index.html'))) {
        res.status(503).type('text').send('Front não compilado. Rode "npm run build" e recarregue.');
        return;
      }
      res.sendFile('index.html', { root: dist });
    });
  }

  app.use(onError);
  return app;
}

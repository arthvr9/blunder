// Copia só o build lite single-thread do Stockfish (~1.7MB) para public/engine.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = join(root, 'node_modules/stockfish/bin');
const out = join(root, 'public/engine');
mkdirSync(out, { recursive: true });
const files = readdirSync(dir).filter((f) => /^stockfish-\d+-lite-single\.(js|wasm)$/.test(f));
if (files.length !== 2) throw new Error(`Build lite-single do Stockfish não encontrado em ${dir}`);
for (const f of files) copyFileSync(join(dir, f), join(out, f.endsWith('.wasm') ? 'stockfish.wasm' : 'stockfish.js'));

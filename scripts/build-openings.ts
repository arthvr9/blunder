// Gera src/engine/openings.json a partir do lichess-org/chess-openings (CC0).
// Uso: npx tsx scripts/build-openings.ts            (baixa os arquivos)
//      npx tsx scripts/build-openings.ts <pasta>    (usa a.tsv … e.tsv já baixados)
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Chess } from 'chess.js';

import { positionKey } from '../src/engine/openings';

const SOURCE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';
const out = fileURLToPath(new URL('../src/engine/openings.json', import.meta.url));
const folder = process.argv[2];

async function read(file: string): Promise<string> {
  if (folder) return readFile(join(folder, file), 'utf8');
  const response = await fetch(`${SOURCE}/${file}`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.text();
}

const names = new Map<string, string>(); // chave → "ECO Nome"
const fens = new Map<string, string>(); // chave → posição, para acusar colisão
for (const letter of ['a', 'b', 'c', 'd', 'e']) {
  const [, ...rows] = (await read(`${letter}.tsv`)).trim().split('\n');
  for (const row of rows) {
    const [eco = '', name = '', pgn = ''] = row.split('\t');
    const chess = new Chess();
    chess.loadPgn(pgn);
    const positions = chess.history({ verbose: true }).map((move) => move.after);
    for (const fen of positions) {
      const key = positionKey(fen);
      const position = fen.split(' ').slice(0, 4).join(' ');
      if ((fens.get(key) ?? position) !== position) throw new Error(`Colisão de chave em ${position}`);
      fens.set(key, position);
    }
    names.set(positionKey(positions.at(-1) ?? ''), `${eco} ${name}`);
  }
}

const lines = [...fens.keys()].sort().map((key) => (names.has(key) ? `${key} ${names.get(key)}` : key));
await writeFile(out, `[\n${lines.map((line) => JSON.stringify(line)).join(',\n')}\n]\n`);
console.log(`${lines.length} posições, ${names.size} com nome`);

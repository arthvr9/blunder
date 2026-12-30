import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** Publica /sw.js com a lista do que guardar para uso sem internet. A versão muda com o conteúdo. */
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle: {
    order: 'post', // depois de o index.html entrar no pacote
    handler(_, bundle) {
      const hash = createHash('sha256').update(readFileSync(path('./scripts/sw.js')));
      const files = ['/'];
      for (const [name, output] of Object.entries(bundle)) {
        hash.update(name);
        if (name === 'index.html' && output.type === 'asset') hash.update(output.source);
        else files.push(`/${name}`);
      }
      const found = readdirSync(path('./public'), { recursive: true, withFileTypes: true });
      for (const entry of found) {
        // og.png é só para as redes sociais.
        if (!entry.isFile() || /\.md$|^og\.png$/.test(entry.name)) continue;
        const full = `${entry.parentPath}/${entry.name}`;
        hash.update(readFileSync(full));
        files.push(full.slice(path('./public').length));
      }
      const version = hash.digest('hex').slice(0, 12);
      const head = `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files.sort())};\n`;
      const source = head + readFileSync(path('./scripts/sw.js'), 'utf8');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  resolve: { alias: { '@': path('./src') } },
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:3001' } },
});

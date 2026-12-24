import { defineConfig, type Plugin } from 'vite'; import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { resolve } from 'node:path';
const sw = (): Plugin => ({ name: 'vhg-sw', apply: 'build', closeBundle() {
  const dist = resolve(import.meta.dirname, 'dist'); const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js').map(f => '/' + resolve(f.parentPath, f.name).slice(dist.length + 1).replaceAll('\\', '/')).filter(f => !/greek|cyrillic/.test(f)).sort();
  const h = createHash('sha256'); files.forEach(f => h.update(f).update(readFileSync(dist + f))); writeFileSync(`${dist}/sw.js`, readFileSync(resolve(import.meta.dirname, 'sw.template.js'), 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)));
} });
export default defineConfig({ plugins: [react(), sw()], server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4000' } }, build: { chunkSizeWarningLimit: 900 } });

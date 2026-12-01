import { defineConfig, type Plugin } from 'vite';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

/** Production Content-Security-Policy, read from deploy/Caddyfile (single source of truth). */
const caddyfile = new URL('../../deploy/Caddyfile', import.meta.url);
const PROD_CSP = existsSync(caddyfile) ? /Content-Security-Policy "([^"]+)"/.exec(readFileSync(caddyfile, 'utf8'))?.[1] ?? '' : '';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

/** Generates dist/sw.js with the full precache list (every built asset + public files). */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'vhg-sw',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = path.join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(p);
        }
      };
      walk(outDir);
      const rel = files.map((f) => '/' + path.relative(outDir, f).replace(/\\/g, '/')).filter((u) => u !== '/sw.js' && !u.endsWith('.map'));
      const hash = createHash('sha256');
      for (const f of files.sort()) if (!f.endsWith('sw.js')) hash.update(readFileSync(f));
      const build = hash.digest('hex').slice(0, 12);
      // Non-hashed files get ?v=build so the precache always fetches the new version.
      const list = rel.map((u) => (u.startsWith('/assets/') ? u : `${u}?v=${build}`));
      list.push('/');
      const sw = readFileSync(new URL('./src/sw/sw.js', import.meta.url), 'utf8')
        .replaceAll('__BUILD__', build)
        .replaceAll('__PRECACHE__', JSON.stringify(list));
      writeFileSync(path.join(outDir, 'sw.js'), sw);
      // the navigation fallback looks up "/index.html" exactly
      console.log(`[vhg-sw] precache ${list.length} files, build ${build}`);
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [serviceWorker()],
  // No source maps in the build (pentest PT-10): production is also deployed by copying dist/ by hand, and the
  // .map files (full TypeScript sources) ended up publicly downloadable. Debug with `vite build --sourcemap`.
  build: { target: 'es2020', sourcemap: false, chunkSizeWarningLimit: 800 },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000', '/files': 'http://localhost:3000' },
  },
  preview: {
    port: 4173,
    // Same CSP as production (deploy/Caddyfile) so E2E runs exercise it.
    headers: PROD_CSP ? { 'Content-Security-Policy': PROD_CSP } : {},
    proxy: { '/api': 'http://localhost:3000', '/files': 'http://localhost:3000' },
  },
  test: { environment: 'jsdom', include: ['test/**/*.test.ts'] },
} as never);

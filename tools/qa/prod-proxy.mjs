#!/usr/bin/env node
/**
 * QA: mimic the production Caddy edge locally so UI tests see what real users see.
 * - serves apps/web/dist with the production CSP/security headers from deploy/Caddyfile
 * - static paths (/assets, /legacy, /icons, /sw.js, manifest) 404 when missing; other paths fall back to index.html
 * - proxies /api and /files to the API via a NON-loopback address, so a NODE_ENV=production API treats the
 *   request as remote (reduced /api/health etc.), like traffic coming through ngrok/Caddy.
 *
 *   QA_UPSTREAM=http://<lan-ip>:3000 QA_PORT=4180 node tools/qa/prod-proxy.mjs
 */
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('../../apps/web/dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const UP = new URL(process.env.QA_UPSTREAM ?? 'http://127.0.0.1:3000');
const PORT = Number(process.env.QA_PORT ?? 4180);
const caddy = readFileSync(new URL('../../deploy/Caddyfile', import.meta.url), 'utf8');
const CSP = (caddy.match(/Content-Security-Policy "([^"]+)"/) ?? [])[1];
if (!CSP) throw new Error('CSP not found in deploy/Caddyfile');
const SEC = { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.map': 'application/json' };
const STATIC = /^\/(assets|legacy|icons)\/|^\/(sw\.js|manifest\.webmanifest)$/;

http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith('/api/') || path.startsWith('/files/')) {
    const p = http.request({ host: UP.hostname, port: UP.port, method: req.method, path: req.url, headers: { ...req.headers, host: `${UP.hostname}:${UP.port}`, 'x-forwarded-proto': 'http' } }, (r) => {
      res.writeHead(r.statusCode, { ...r.headers, ...SEC });
      r.pipe(res);
    });
    p.on('error', () => { res.writeHead(502); res.end('bad gateway'); });
    req.pipe(p);
    return;
  }
  const file = normalize(join(ROOT, path));
  const ok = file.startsWith(normalize(ROOT)) && existsSync(file) && statSync(file).isFile();
  if (!ok && STATIC.test(path)) { res.writeHead(404, SEC); res.end('not found'); return; }
  const target = ok ? file : join(ROOT, 'index.html');
  res.writeHead(200, { ...SEC, 'content-type': TYPES[extname(target)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(readFileSync(target));
}).listen(PORT, () => console.log(`prod-proxy :${PORT} → ${UP.href} (CSP from Caddyfile)`));

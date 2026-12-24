// PostgreSQL riêng cho dự án (cổng 5544, dữ liệu ở .data/pg). Không đụng tới PostgreSQL đang cài trên máy.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), dir = join(root, '.data', 'pg'), port = 5544;
const bin = process.env.PG_BIN || ['C:/Program Files/PostgreSQL/16/bin', 'C:/Program Files/PostgreSQL/17/bin', '/usr/lib/postgresql/16/bin'].find(existsSync);
if (!bin) { console.error('Không tìm thấy PostgreSQL. Đặt PG_BIN trỏ tới thư mục bin.'); process.exit(1); }
const exe = n => join(bin, process.platform === 'win32' ? `${n}.exe` : n);
const run = (n, a, env = {}) => execFileSync(exe(n), a, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ...env } });
const running = () => spawnSync(exe('pg_ctl'), ['-D', dir, 'status'], { stdio: 'ignore' }).status === 0;
if (process.argv[2] === 'stop') { if (running()) run('pg_ctl', ['-D', dir, '-m', 'fast', 'stop']); console.log('Đã dừng'); process.exit(0); }
const envFile = join(root, '.env');
if (!existsSync(envFile)) writeFileSync(envFile, `DATABASE_URL=postgres://vhg:${randomBytes(18).toString('hex')}@127.0.0.1:${port}/vhg_qc\nPORT=4000\nMEDIA_DIR=.data/media\n`);
const url = new URL(/^DATABASE_URL=(.+)$/m.exec(readFileSync(envFile, 'utf8'))[1].trim());
if (!existsSync(join(dir, 'PG_VERSION'))) {
  mkdirSync(join(root, '.data'), { recursive: true }); const pw = join(root, '.data', 'pw.tmp'); writeFileSync(pw, url.password);
  try { run('initdb', ['-D', dir, '-U', url.username, '-A', 'scram-sha-256', `--pwfile=${pw}`, '-E', 'UTF8', '--locale=C']); } finally { rmSync(pw, { force: true }); }
}
if (!running()) run('pg_ctl', ['-D', dir, '-l', join(root, '.data', 'pg.log'), '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start']);
for (const db of ['vhg_qc', 'vhg_qc_test']) spawnSync(exe('createdb'), ['-h', '127.0.0.1', '-p', String(port), '-U', url.username, db], { stdio: 'ignore', env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) } });
console.log(`PostgreSQL sẵn sàng ở 127.0.0.1:${port}`);

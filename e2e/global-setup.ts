import { execSync } from 'node:child_process';

/** Fresh demo dataset before the E2E run (dev/test database only — the script refuses otherwise). */
export default function globalSetup() {
  if (!process.env.DATABASE_URL) {
    throw new Error('E2E wipes its database: run with DATABASE_URL=postgresql://…/vhgqc_qa (never the dev DB from apps/api/.env)');
  }
  execSync('node --env-file=.env --import tsx src/scripts/reset-demo.ts', {
    cwd: 'apps/api', stdio: 'inherit', env: { ...process.env, ALLOW_DB_RESET: 'true' },
  });
}

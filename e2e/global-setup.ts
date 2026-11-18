import { execSync } from 'node:child_process';

/** Fresh demo dataset before the E2E run (dev/test database only — the script refuses otherwise). */
export default function globalSetup() {
  execSync('node --env-file=.env --import tsx src/scripts/reset-demo.ts', {
    cwd: 'apps/api', stdio: 'inherit', env: { ...process.env, ALLOW_DB_RESET: 'true' },
  });
}

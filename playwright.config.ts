import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the real stack (API + PostgreSQL + storage + built PWA via `vite preview`).
 * Prerequisites: database migrated & seeded with demo data (see docs/TEST_REPORT.md),
 * apps/api/.env present, `npm run build -w apps/web` done.
 */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: [
    { command: 'node --env-file=.env --import tsx src/server.ts', cwd: 'apps/api', url: 'http://localhost:3000/api/health', reuseExistingServer: true, timeout: 60_000 },
    { command: 'npx vite preview --port 4173 --strictPort', cwd: 'apps/web', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 60_000 },
  ],
});

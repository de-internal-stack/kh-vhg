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
    // MFA_KEY: a fixed test key so the 2FA flows can run (overrides nothing set in apps/api/.env).
    { command: 'node --env-file=.env --import tsx src/server.ts', cwd: 'apps/api', url: 'http://localhost:3000/api/health', reuseExistingServer: true, timeout: 60_000,
      env: { ...(process.env as Record<string, string>), MFA_KEY: process.env.MFA_KEY ?? 'dGVzdC1tZmEta2V5LTAxMjM0NTY3ODlhYmNkZWZnaGk=' } },
    { command: 'npx vite preview --port 4173 --strictPort', cwd: 'apps/web', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 60_000 },
  ],
});

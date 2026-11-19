/**
 * BUG-1 regression: in production /api/health is reduced to {status} and Settings hung on "Đang tải…".
 * The Settings page must render with full, partial or missing /api/v1/admin/system data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMock = vi.fn();
vi.mock('../src/core/api', () => ({
  api: (...a: unknown[]) => apiMock(...a),
  ApiError: class ApiError extends Error { kind = 'server'; },
}));
vi.mock('../src/ui/mfa', () => ({ securityCardHtml: () => '<div id="sec-card"></div>', bindSecurityCard: () => {} }));

const { installSettings } = await import('../src/ui/settings');

const USERS = { users: [{ id: 'u1', username: 'admin1', name: 'Admin', role: 'admin', org: null, active: true }] };
const g = globalThis as unknown as Record<string, unknown>;
g.esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
g.setPage = (_t: string, html: string) => { document.getElementById('page-content')!.innerHTML = html; };
g.toast = () => {};
g.openModal = () => {};
g.closeModal = () => {};

function route(system: () => Promise<unknown>) {
  apiMock.mockImplementation((path: string) => (path === '/api/v1/admin/system' ? system() : path === '/api/v1/admin/users' ? Promise.resolve(USERS) : Promise.reject(new Error(path))));
}

async function renderSettings() {
  installSettings({ local: {} as never, sync: { sync: () => {} } as never, user: { id: 'u1' } });
  (window as unknown as { renderSettings: () => Promise<void> | void }).renderSettings();
  const pc = document.getElementById('page-content')!;
  await vi.waitFor(() => expect(pc.textContent).not.toContain('Đang tải…'));
  return pc.textContent ?? '';
}

describe('Settings page (production /api/health shape)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="page-content"></div>';
    apiMock.mockReset();
  });

  it('renders full system info', async () => {
    route(() => Promise.resolve({ status: 'ok', db: true, storage: true, storageDriver: 's3', mfaAvailable: true, mfaRequiredRoles: ['admin'] }));
    const t = await renderSettings();
    expect(t).toContain('Tài khoản (1)');
    expect(t).toContain('S3 · OK');
    expect(t).toContain('bắt buộc: admin');
  });

  it('renders partial data (e.g. the reduced production /api/health shape) without throwing', async () => {
    route(() => Promise.resolve({ status: 'ok' }));
    const t = await renderSettings();
    expect(t).toContain('Tài khoản (1)');
    expect(t).toContain('Không xác định · Không xác định');
    expect(t).not.toContain('undefined');
  });

  it('renders when the system call is rejected', async () => {
    route(() => Promise.reject(new Error('403')));
    const t = await renderSettings();
    expect(t).toContain('Tài khoản (1)');
    expect(t).toContain('Không truy cập được');
  });

  it('shows an error instead of "Đang tải…" when the users call fails', async () => {
    apiMock.mockRejectedValue(new Error('boom'));
    const t = await renderSettings();
    expect(t).toContain('boom');
  });

  it('shows an error if building the page itself throws', async () => {
    route(() => Promise.resolve({ status: 'ok' }));
    apiMock.mockImplementation((p: string) => Promise.resolve(p === '/api/v1/admin/users' ? { users: [null] } : {}));
    const t = await renderSettings();
    expect(t).toContain('Không tải được trang Cài đặt');
  });
});

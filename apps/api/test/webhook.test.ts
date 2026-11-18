import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { freshApp, loginAs, call, pullAll, type Session } from './setup.js';
import { mapPayload } from '../src/webhooks/po-mapper.js';
import { existsSync } from 'node:fs';

// Real Base Service payloads contain customer data (bank accounts, tax codes, names) and are NOT committed.
// Put them in apps/api/test/ locally to run these tests; they are skipped otherwise.
const hasFixture = (f: string) => existsSync(new globalThis.URL(`./${f}`, import.meta.url));

const URL = '/api/v1/webhooks/base-service/po';
const TOKEN = 'test-webhook-secret-0123456789';
let app: FastifyInstance;
let admin: Session, lead: Session;

const hook = (payload: unknown, headers: Record<string, string> = { 'x-webhook-token': TOKEN }, url = URL) =>
  app.inject({ method: 'POST', url, payload: payload as never, headers: { 'content-type': 'application/json', ...headers } });

beforeAll(async () => {
  app = await freshApp();
  admin = await loginAs(app, 'admin', 'Admin@12345');
  lead = await loginAs(app, 'lead1');
});
afterAll(async () => {
  await app?.close();
  const { prisma } = await import('../src/db.js');
  await prisma.$disconnect();
});

describe('Base Service PO webhook', () => {
  it('rejects missing / wrong token', async () => {
    expect((await hook({ po_number: '1' }, {})).statusCode).toBe(401);
    expect((await hook({ po_number: '1' }, { 'x-webhook-token': 'nope' })).statusCode).toBe(401);
  });

  it('creates a PO with lines (header token, no CSRF header needed)', async () => {
    const r = await hook({
      po_number: '60001', product_name: 'Plywood 18mm D+', supplier: 'WOODAXIS', customer: 'Fabuwood', etd: '20/12/2026',
      items: [{ sku: 'PLY-18', description: 'Plywood 18mm', quantity: '1,200', uom: 'sheet' }, { item_code: 'PAL-48', name: 'Pallet 48', qty: 14 }],
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ok: true, status: 'processed', pos: ['PO-60001'] });
    const po = (await pullAll(app, lead)).records.get('pos:PO-60001')!.data!;
    expect(po).toMatchObject({ product: 'Plywood 18mm D+', factory: 'WOODAXIS', buyer: 'Fabuwood', etd: '2026-12-20', qty: 1214 });
    expect((po.lines as unknown[]).length).toBe(2);
  });

  it('accepts Bearer, arrays and {data:[...]} wrappers; rejects ?token= (VULN-10: secrets in URLs leak to logs)', async () => {
    let r = await hook({ data: [{ poNo: 'PO-60002', product: 'Door', lines: [] }, { poNo: 'PO-60003', product: 'Frame' }] }, { authorization: `Bearer ${TOKEN}` });
    expect(r.json().pos).toEqual(['PO-60002', 'PO-60003']);
    r = await hook([{ po: '60004', title: 'Cabinet' }], {}, `${URL}?token=${TOKEN}`);
    expect(r.statusCode).toBe(401);
    r = await hook([{ po: '60004', title: 'Cabinet' }]);
    expect(r.json().pos).toEqual(['PO-60004']);
  });

  it('HMAC signature: valid → 200; wrong body, wrong secret or stale timestamp → 401', async () => {
    const { createHmac } = await import('node:crypto');
    const signed = (body: string, ts = Math.floor(Date.now() / 1000), secret = TOKEN, sentBody = body) =>
      app.inject({ method: 'POST', url: URL, payload: sentBody, headers: {
        'content-type': 'application/json', 'x-webhook-timestamp': String(ts),
        'x-webhook-signature': 'sha256=' + createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex'),
      } });
    const body = JSON.stringify({ po_number: '60090', product: 'Signed' });
    expect((await signed(body)).statusCode).toBe(200);
    expect((await signed(body, undefined, undefined, body.replace('Signed', 'Tampered'))).statusCode).toBe(401);
    expect((await signed(body, undefined, 'another-secret-0123456789-xx')).statusCode).toBe(401);
    expect((await signed(body, Math.floor(Date.now() / 1000) - 3600)).statusCode).toBe(401);
  });

  it('duplicate delivery is a no-op (event id header or identical body)', async () => {
    const body = { po_number: '60005', product: 'X', items: [{ code: 'A', name: 'A', qty: 1 }] };
    const a = await hook(body, { 'x-webhook-token': TOKEN, 'x-event-id': 'evt-1' });
    const b = await hook(body, { 'x-webhook-token': TOKEN, 'x-event-id': 'evt-1' });
    expect(a.json().duplicate).toBeUndefined();
    expect(b.json()).toMatchObject({ duplicate: true, pos: ['PO-60005'] });
  });

  it('partial update keeps existing lines and fields', async () => {
    const r = await hook({ po_number: '60001', etd: '2027-01-05' });
    expect(r.json().status).toBe('processed');
    const po = (await pullAll(app, lead)).records.get('pos:PO-60001')!.data!;
    expect(po).toMatchObject({ etd: '2027-01-05', factory: 'WOODAXIS', product: 'Plywood 18mm D+' });
    expect((po.lines as unknown[]).length).toBe(2);
  });

  it('stores unrecognised payloads for review (202 ignored) and admin can list + replay', async () => {
    const r = await hook({ hello: 'world', something: { nested: true } });
    expect(r.statusCode).toBe(202);
    expect(r.json().status).toBe('ignored');
    expect((await call(app, lead, 'GET', '/api/v1/admin/webhook-events')).statusCode).toBe(403);
    const list = (await call(app, admin, 'GET', '/api/v1/admin/webhook-events')).json().events;
    const ev = list.find((e: { id: string }) => e.id === r.json().eventId);
    expect(ev.payload).toEqual({ hello: 'world', something: { nested: true } });
    expect(ev.headers['content-type']).toContain('application/json');
    expect((await call(app, admin, 'POST', `/api/v1/admin/webhook-events/${ev.id}/replay`, {})).json().status).toBe('ignored');
  });

  it('PO created by webhook can be used to create an inspection', async () => {
    const { mid } = await import('./setup.js');
    const r = await call(app, lead, 'POST', '/api/v1/sync/push', { mutations: [{ mutationId: mid(), collection: 'inspections', id: 'INS-WH-1', op: 'upsert', baseVersion: 0,
      data: { id: 'INS-WH-1', type: 'PLY', poId: 'PO-60001', assignedTo: 'qc1', createdBy: 'lead1', status: 'pending', dueDate: '2026-12-01' } }] });
    expect(r.json().results[0].status).toBe('applied');
  });
});

describe('PO mapper', () => {
  it('normalises ids and dates, reports what it cannot read', () => {
    const r = mapPayload({ orders: [{ order_number: ' 77 ', delivery_date: 1798761600, products: [{ foo: 1 }, { code: 'X' }] }, { nothing: 1 }] });
    expect(r.pos[0]).toMatchObject({ id: 'PO-77', etd: '2027-01-01' });
    expect(r.pos[0].lines).toHaveLength(1);
    expect(r.problems.length).toBe(2);
  });
});

describe('Base Service webhook_output payload', () => {
  it.skipIf(!hasFixture('fixtures-base-po.json'))('decodes the real service.base.vn payload into PO-56191 with 2 lines', async () => {
    const { readFileSync } = await import('node:fs');
    const p = JSON.parse(readFileSync(new globalThis.URL('./fixtures-base-po.json', import.meta.url), 'utf8'));
    const r = mapPayload(p);
    expect(r.problems).toEqual([]);
    expect(r.pos).toHaveLength(1);
    const po = r.pos[0];
    expect(po).toMatchObject({ id: 'PO-56191', factory: 'WOODAXIS', buyer: 'FBS', etd: '2026-11-15' });
    expect(po.lines.map((l) => [l.code, l.qty])).toEqual([['IN PLY 1/2-2 SIDE', 1050], ['IN PLY 3/4-2 SIDE', 600]]);
  });
});

describe('Base Service custom fields', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await freshApp(); });
  afterAll(async () => { await app.close(); });

  it.skipIf(!hasFixture('fixtures-base-po-2.json'))('keeps every custom field, merges detail tables into lines, and syncs them to clients', async () => {
    const { readFileSync } = await import('node:fs');
    const p = JSON.parse(readFileSync(new globalThis.URL('./fixtures-base-po-2.json', import.meta.url), 'utf8'));
    const r = await app.inject({ method: 'POST', url: '/api/v1/webhooks/base-service/po', headers: { 'x-webhook-token': 'test-webhook-secret-0123456789' }, payload: p });
    expect(r.statusCode).toBe(200);
    const lead = await loginAs(app, 'lead1');
    const all = await pullAll(app, lead);
    const po = all.records.get('pos:PO-56191')!.data as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(po).toMatchObject({ factory: 'WOODBON', buyer: 'Floral Charm Co,. LTD', etd: '2026-11-15', qty: 1650 });
    expect(po.sourceUrl).toMatch(/^https:\/\/service\.base\.vn\//);
    const labels = po.customFields.map((f: { label: string }) => f.label);
    expect(labels).toEqual(expect.arrayContaining(['Bên bán', 'Bên mua', 'Hàng mẫu', 'Pháp nhân', 'Cảng dỡ hàng', 'Tổng tiền', 'File chứng từ', 'Delivery date / Ngày giao hàng']));
    const seller = po.customFields.find((f: { label: string }) => f.label === 'Bên bán');
    expect(seller.details).toEqual(expect.arrayContaining([{ label: 'Incoterms tiếng Anh', value: 'FOB' }]));
    expect(po.lines[0].attrs).toEqual(expect.arrayContaining([{ label: 'Color', value: 'UV – 2 Side' }, { label: 'UNIT PRICE (USD)', value: '29.81' }, { label: 'AMOUNT', value: '31,300.500' }, { label: 'NOTE', value: 'a' }]));
  });
});

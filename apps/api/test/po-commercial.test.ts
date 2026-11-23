import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { freshApp, loginAs, call, pullAll } from './setup.js';
import { stripCommercial } from '../src/sync/pull.js';

describe('F-5: commercial PO data never reaches QC devices', () => {
  it('stripCommercial drops prices, bank accounts, payment terms, approvers — keeps inspection data', () => {
    const out = stripCommercial({
      id: 'PO-1', sourceUrl: 'https://base.example/po/1',
      customFields: [
        { label: 'Tổng tiền', value: '300.00 USD' },
        { label: 'Delivery date / Ngày giao hàng', value: '15/11/2026' },
        { label: 'Bản vẽ kỹ thuật / tiêu chuẩn đánh giá', value: 'drawing-v3.pdf' },
        { label: 'Bên bán', value: 'WOODBON', details: [{ label: 'Số tài khoản tiếng Anh', value: 'Beneficiary…' }, { label: 'Port of Loading tiếng Anh', value: 'Laem Chabang' }] },
        { label: 'Pháp nhân', value: 'FBS', details: [{ label: 'BOD duyệt thanh toán', value: 'x' }] },
      ],
      lines: [{ code: 'A', qty: 1, attrs: [{ label: 'UNIT PRICE (USD)', value: '9' }, { label: 'TOTAL AMOUNT', value: '9' }, { label: 'CONT #NO.', value: 'C1' }] }],
    });
    const s = JSON.stringify(out);
    for (const bad of ['300.00', 'Beneficiary', 'BOD', 'UNIT PRICE', 'TOTAL AMOUNT', 'base.example']) expect(s).not.toContain(bad);
    for (const ok of ['15/11/2026', 'drawing-v3.pdf', 'WOODBON', 'Laem Chabang', 'CONT #NO.']) expect(s).toContain(ok);
  });
});

describe('F-5 end to end', () => {
  let app: FastifyInstance;
  beforeAll(async () => { app = await freshApp(); });
  afterAll(async () => { await app?.close(); const { prisma } = await import('../src/db.js'); await prisma.$disconnect(); });
  it('QC pull of an assigned PO has no commercial fields; Lead still sees them', async () => {
    const lead = await loginAs(app, 'lead1');
    const r = await call(app, lead, 'PUT', '/api/v1/admin/pos/PO-56191', {
      product: 'Plywood', factory: 'WOODAXIS', buyer: 'Viet Hong', etd: '2026-11-15',
      lines: [{ code: 'PLY', name: 'Plywood', qty: 10, unit: 'pcs', attrs: [{ label: 'UNIT PRICE (USD)', value: '12.5' }] }],
      customFields: [{ label: 'Tổng tiền', value: '125.00 USD' }, { label: 'Hàng mẫu', value: '36' }],
    });
    expect(r.statusCode).toBe(200);
    const qc4 = await loginAs(app, 'qc4'); // INS-PLY-56191 is assigned to qc4
    const q = (await pullAll(app, qc4)).records.get('pos:PO-56191')!.data!;
    expect(JSON.stringify(q)).not.toMatch(/125\.00|UNIT PRICE|12\.5/);
    expect(JSON.stringify(q)).toContain('Hàng mẫu');
    const l = (await pullAll(app, lead)).records.get('pos:PO-56191')!.data!;
    expect(JSON.stringify(l)).toContain('125.00 USD');
  });
});

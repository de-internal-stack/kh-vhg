import test from 'node:test'; import assert from 'node:assert/strict';
import { validateDefinition, validateLayout, evaluateForm, initialAnswers, type Context } from '../src/index.ts';
import { TEMPLATES, CATALOGS } from '../../../apps/api/src/seed-templates.ts';
const ctx: Context = { po: { code: 'P', allCodes: 'P', qty: 1050, product: 'x', factory: 'f', factoryFull: 'F', buyer: 'b', itemCodes: 'A,B' }, pos: [], lines: [{ id: 1, code: 'A', part: 'Cánh', qty: 150, po: 'P' }, { id: 2, code: 'B', part: 'Cánh', qty: 600, po: 'P' }], inspection: {}, user: { name: 'Q' }, catalogs: Object.fromEntries(CATALOGS.map(c => [c.code, c.items])) };
for (const t of TEMPLATES) test(`mẫu ${t.code}: cấu hình và báo cáo hợp lệ`, () => { assert.deepEqual(validateDefinition(t.def, { catalogs: CATALOGS.map(c => c.code) }), []); t.reports.forEach(r => assert.deepEqual(validateLayout(r.layout, t.def), [])); const e = evaluateForm(t.def, initialAnswers(t.def, ctx), ctx); assert.equal(e.result, null, 'phiếu trống chưa có kết luận'); });
const get = (c: string) => TEMPLATES.find(t => t.code === c)!.def;
test('PLY: số đo tự kết luận, lỗi tự phân loại, lỗi nghiêm trọng → FAIL', () => {
  const d = get('11B-PLY'); const a = initialAnswers(d, ctx); assert.equal(a.smp, 80); const P = [{ id: 'x' }];
  a.adh = '5B'; a.ms.forEach((r: any, i: number) => { r.dmin = i === 4 ? 8.3 : i === 5 ? 33 : 1; r.dmax = i === 4 ? 10 : i === 5 ? 36 : 2; if (i !== 4 && i !== 5) r.res = 'PASS'; }); a.mt.forEach((r: any) => { r.res = 'PASS'; r.ph = P; });
  let e = evaluateForm(d, a, ctx); assert.equal(e.values.ms[4].res, 'PASS'); assert.equal(e.result, 'PASS'); assert.deepEqual(e.issues, []);
  a.df = [{ _id: 'k1', d: 'TC11', q: 4, ph: P }]; e = evaluateForm(d, a, ctx); assert.equal(e.values.df[0].sev, 'major'); assert.equal(e.values.rate, 5); assert.equal(e.result, null, 'QC phải chọn'); assert.equal(e.ncr.length, 1);
  a.df[0].d = 'TC08'; e = evaluateForm(d, a, ctx); assert.equal(e.result, 'FAIL'); assert.equal(e.alerts.length, 1);
  a.df = []; a.ms[4].dmax = 12; e = evaluateForm(d, a, ctx); assert.equal(e.values.ms[4].res, 'FAIL'); assert.equal(e.result, 'FAIL', 'độ ẩm là lỗi critical');
});
test('WW: kết luận dòng và N/A', () => {
  const d = get('11A-WW'); const a = initialAnswers(d, ctx); assert.deepEqual(a.it.map((r: any) => r.qi), [20, 80]); for (let i = 0; i < 12; i++) a.it[0][`c${i}`] = 'PASS'; a.it[1].na = true; a.it[1].why = 'chất hàng trước';
  let e = evaluateForm(d, a, ctx); assert.deepEqual(e.values.it.map((r: any) => r.res), ['PASS', 'N/A']); assert.equal(e.result, 'PASS'); a.it[0].c7 = 'FAIL'; e = evaluateForm(d, a, ctx); assert.equal(e.values.it[0].res, 'FAIL'); assert.equal(e.result, null); assert.equal(e.issues.filter(i => i.level === 'error' && i.field === 'it').length, 2);
});
test('PIG: ΔE theo từng nguồn sáng', () => { const d = get('11D-PIG'); const a = initialAnswers(d, ctx); Object.assign(a.xr[1], { L: 78, a: 1, b: 7 }); assert.equal(evaluateForm(d, a, ctx).values.xr[1].res, null); a.mst.forEach((r: any, i: number) => Object.assign(r, { L: 78 + i, a: 1, b: 7 })); const e = evaluateForm(d, a, ctx); assert.equal(e.values.xr[1].de, 1); assert.equal(e.values.xr[1].res, 'PASS'); assert.equal(e.values.xr[0].de, null); });

import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, evaluate, evaluateForm, validateDefinition, emptyDefinition, toDisplay, toStored, mergeAnswers, stripForRole, initialAnswers, renderReport, autoLayout, validateLayout, VN, type Definition, type Context, type Component } from '../src/index.ts';

const ctx: Context = { po: { code: 'PO-1', qty: 1050, factory: 'A' }, pos: [], lines: [{ id: 1, code: 'X1', qty: 100 }, { id: 2, code: 'X2', qty: 50 }], inspection: {}, user: { name: 'QC' }, catalogs: { AQL: [{ value: '50', label: '', upTo: 500 }, { value: '80', label: '', upTo: 1200 }] } };
const env = (v: any = {}) => ({ get: ([a, b]: string[]) => (b ? v[a]?.map((r: any) => r[b]) : v[a]), lookup: () => null });
const run = (s: string, v?: any) => evaluate(compile(s), env(v));
const F = (o: Partial<Component> & { id: string; type: any }): Component => ({ key: o.id, label: o.id, ...o }) as Component;
const c = (v: any) => ({ kind: 'const' as const, value: v });
const defOf = (components: Component[], rules: any[] = []): Definition => ({ ...emptyDefinition(), form: { schemaVersion: 1, components }, rules });

test('phép toán, hàm và thứ tự ưu tiên', () => {
  assert.equal(run('1+2*3^2'), 19); assert.equal(run('ROUND(1.005,2)'), 1.01); assert.equal(run('ROUND(-2.5)'), -3);
  assert.equal(run('ABS(12.3-12)<=0.3'), true, 'không lỗi dấu phẩy động khi so dung sai');
  assert.equal(run('SUM({t.a})', { t: [{ a: 1 }, { a: null }, { a: 2.5 }] }), 3.5);
  assert.equal(run('COUNTIF({t.a},">=2")', { t: [{ a: 1 }, { a: 2 }, { a: 3 }] }), 2);
  assert.equal(run('SUMIF({t.k},"x",{t.a})', { t: [{ k: 'x', a: 1 }, { k: 'y', a: 5 }, { k: 'x', a: 3 }] }), 4);
  assert.equal(run('1/0'), null); assert.equal(run('IF({x}>1,"a","b")'), null, 'thiếu dữ liệu thì chưa kết luận');
  assert.equal(run('IF(OR({x}>1,TRUE),"a","b")'), 'a'); assert.equal(run('AVG(2,4)'), 3); assert.equal(run('MIN(3,1)&"-"&MAX(3,1)'), '1-3');
});
test('không thực thi JavaScript', () => {
  for (const s of ['alert(1)', 'constructor', 'toString()', 'process.exit()', 'a=>1', '`x`', 'this', '[1]', 'hasOwnProperty("a")', '__proto__(1)']) assert.throws(() => compile(s), s);
  assert.throws(() => compile('('.repeat(100) + '1' + ')'.repeat(100)));
  const d = defOf([F({ id: 'a', type: 'calc', formula: 'COALESCE({po.constructor},"none")' })]);
  assert.equal(evaluateForm(d, {}, ctx).values.a, 'none');
});
test('phát hiện vòng lặp, tham chiếu sai, sai kiểu', () => {
  const cyc = defOf([F({ id: 'a', type: 'calc', formula: '{b}+1' }), F({ id: 'b', type: 'calc', formula: '{a}+1' })]);
  assert.ok(validateDefinition(cyc).some(i => /Vòng lặp/.test(i.message)));
  const viaRule = defOf([F({ id: 'a', type: 'number' }), F({ id: 'k', type: 'conclusion' }), F({ id: 'b', type: 'calc', formula: 'IF({k}="PASS",1,0)' })], [{ id: 'r', name: 'r', enabled: true, when: { op: 'and', items: [{ left: { kind: 'field', ref: 'b' }, cmp: 'eq', right: c(1) }] }, then: [{ type: 'setValue', target: 'k', value: c('PASS') }], else: [] }]);
  assert.ok(validateDefinition(viaRule).some(i => /Vòng lặp/.test(i.message)));
  assert.ok(validateDefinition(defOf([F({ id: 'a', type: 'calc', formula: '{zzz}+1' })])).some(i => /Không tìm thấy/.test(i.message)));
  assert.ok(validateDefinition(defOf([F({ id: 't', type: 'text' }), F({ id: 'a', type: 'calc', formula: '{t}+1' })])).some(i => /chỉ dùng cho số/.test(i.message)));
  assert.ok(validateDefinition(defOf([F({ id: 't', type: 'table', columns: [F({ id: 'x', type: 'number' })] }), F({ id: 'a', type: 'calc', formula: '{t.x}+1' })])).some(i => /cả cột/.test(i.message)));
});

const table = F({ id: 't', type: 'table', rowSource: 'fixed', fixedRows: [{ id: 'd', cells: { n: 'Dài', std: 2440, tol: 2 } }, { id: 'r', cells: { n: 'Rộng', std: 1220, tol: 1.5 } }], columns: [
  F({ id: 'n', type: 'text', readonly: true }), F({ id: 'std', type: 'decimal', readonly: true }), F({ id: 'tol', type: 'decimal', readonly: true }), F({ id: 'v', type: 'decimal', required: true }),
  F({ id: 'k', type: 'calc', formula: 'IF(ABS({row.v}-{row.std})<={row.tol},"PASS","FAIL")' }), F({ id: 'mo', type: 'text' }), F({ id: 'p', type: 'photo' }) ] });
const cond = (fn: string, where: string, cmp: string, v: any) => ({ op: 'and', items: [{ left: { kind: 'agg', fn, table: 't', col: 'k', where }, cmp, right: c(v) }] });
const tolDef = defOf([table, F({ id: 'cc', type: 'conclusion', required: true })], [
  { id: 'r1', name: 'FAIL cần mô tả + ảnh', enabled: true, table: 't', when: { op: 'and', items: [{ left: { kind: 'row', ref: 'k' }, cmp: 'eq', right: c('FAIL') }] }, then: [{ type: 'require', target: 't.mo' }, { type: 'requirePhoto', target: 't.p', min: 2 }, { type: 'proposeNcr', severity: 'major', title: '{row.n} ngoài dung sai' }], else: [] },
  { id: 'r2', name: 'kết luận', enabled: true, when: cond('COUNTIF', 'FAIL', 'gt', 0), then: [{ type: 'setValue', target: 'cc', value: c('FAIL') }], else: [] },
  { id: 'r3', name: 'đạt', enabled: true, when: cond('COUNTIF', 'PASS', 'eq', 2), then: [{ type: 'setValue', target: 'cc', value: c('PASS') }], else: [] } ]);

test('bảng dung sai: kết quả dòng, kết luận chung, bắt buộc ảnh, đề xuất NCR', () => {
  assert.deepEqual(validateDefinition(tolDef).filter(i => i.level === 'error'), []);
  let e = evaluateForm(tolDef, {}, ctx); assert.equal(e.result, null);
  e = evaluateForm(tolDef, { t: [{ _id: 'd', v: 2442 }, { _id: 'r', v: 1221.5 }] }, ctx); assert.equal(e.result, 'PASS'); assert.equal(e.issues.length, 0);
  e = evaluateForm(tolDef, { t: [{ _id: 'd', v: 2443, p: [{ id: 'x' }], std: 9999 }, { _id: 'r', v: 1220 }] }, ctx);
  assert.equal(e.values.t[0].std, 2440, 'không sửa được chuẩn'); assert.equal(e.result, 'FAIL');
  assert.deepEqual(e.issues.map(i => i.col).sort(), ['mo', 'p']); assert.equal(e.ncr[0].title, 'Dài ngoài dung sai');
});
test('ẩn/hiện: trường ẩn không tính và không bắt buộc', () => {
  const vis = { op: 'and' as const, items: [{ left: { kind: 'field' as const, ref: 'a' }, cmp: 'eq' as const, right: c('FAIL') }] };
  const d = defOf([F({ id: 'a', type: 'passfail' }), F({ id: 's', type: 'section', visibleWhen: vis, children: [F({ id: 'q', type: 'number', required: true })] }), F({ id: 'x', type: 'calc', formula: 'SUM({q},1)' })]);
  let e = evaluateForm(d, { a: 'PASS', q: 5 }, ctx); assert.equal(e.values.x, 1); assert.equal(e.issues.length, 0);
  e = evaluateForm(d, { a: 'FAIL', q: 5 }, ctx); assert.equal(e.values.x, 6);
  e = evaluateForm(d, { a: 'FAIL' }, ctx); assert.equal(e.issues[0].field, 'q');
});
test('dòng theo PO, tra danh mục, đổi mã trường không hỏng công thức', () => {
  const t = F({ id: 'l', type: 'table', rowSource: 'poLines', columns: [F({ id: 'm', type: 'text', source: 'line.code', readonly: true }), F({ id: 'q', type: 'number', source: 'line.qty' })] });
  const d = defOf([t, F({ id: 'n', key: 'co_mau', type: 'calc', formula: 'LOOKUP({po.qty},"AQL")' })]);
  const e = evaluateForm(d, initialAnswers(d, ctx), ctx); assert.deepEqual(e.values.l.map((r: any) => [r.m, r.q]), [['X1', 100], ['X2', 50]]); assert.equal(e.values.n, 80);
  assert.equal(toDisplay('{n}*2+SUM({l.q})', d.form), '{co_mau}*2+SUM({l.q})'); assert.equal(toStored('{co_mau}*2', d.form), '{n}*2');
});
test('server giữ trường không được sửa, bỏ trường lạ, che trường không được xem', () => {
  const d = defOf([F({ id: 'a', type: 'text' }), F({ id: 'b', type: 'text', editRoles: ['lead'] }), F({ id: 'z', type: 'text', viewRoles: ['lead'] }), F({ id: 'k', type: 'calc', formula: '1' })]);
  const m = mergeAnswers(d, { a: 'x', b: 'hack', z: 'hack', k: 99, evil: 1 }, { b: 'cũ', z: 'mật' }, 'qc'); assert.deepEqual(m, { a: 'x', b: 'cũ', z: 'mật' });
  assert.deepEqual(stripForRole(d, m, 'qc'), { a: 'x', b: 'cũ' });
});
test('báo cáo escape HTML và ánh xạ đúng trường', () => {
  const l = autoLayout(tolDef, 'T', 'BM'); assert.deepEqual(validateLayout(l, tolDef), []);
  const e = evaluateForm(tolDef, { t: [{ _id: 'd', v: 2443, mo: '<script>x</script>' }] }, ctx);
  const h = renderReport(l, { def: tolDef, values: e.values, ctx, meta: { code: 'I', status: '', result: 'FAIL', templateName: '', templateCode: '', templateVersion: 1, draft: false }, company: { name: '', nameEn: '' }, approvals: [], ncrs: [], img: () => null }).html;
  assert.ok(!h.includes('<script>x') && h.includes('&lt;script&gt;x') && h.includes('2.443'));
});
test('Báo cáo: mốc thời gian UTC hiện theo giờ Việt Nam, giá trị người dùng nhập giữ nguyên', () => {
  assert.equal(VN('2026-12-24T17:30:00.000Z'), '25/12/2026 00:30'); assert.equal(VN('2026-12-24T17:30'), '24/12/2026 17:30'); assert.equal(VN('2026-12-24'), '24/12/2026');
});

import type { Component, Definition, FormSchema, Workflow, Operand, Cond, CondGroup, Rule } from './types.ts';
import { CONTAINER_TYPES, GRID_TYPES, INPUT_TYPES, STATIC_TYPES, CHOICE_TYPES, PHOTO_TYPES } from './types.ts';
import { compile, ExprError, refsOf, typeCheck, mapRefs, type VType } from './expr.ts';

const has = (l: readonly string[], t: string) => l.includes(t);
export const isStatic = (c: Component) => has(STATIC_TYPES, c.type);
export const isContainer = (c: Component) => has(CONTAINER_TYPES, c.type);
export const isGrid = (c: Component) => has(GRID_TYPES, c.type);
export const isInput = (c: Component) => has(INPUT_TYPES, c.type);
export const isPhoto = (c: Component) => has(PHOTO_TYPES, c.type);
export const isChoice = (c: Component) => has(CHOICE_TYPES, c.type);
/** Giá trị do hệ thống tính, người dùng không nhập. */
export const isComputed = (c: Component) => c.type === 'calc' || !!c.formula;

export const PASSFAIL = [
  { value: 'PASS', label: 'Đạt', tone: 'ok' as const }, { value: 'FAIL', label: 'Không đạt', tone: 'bad' as const }, { value: 'N/A', label: 'N/A', tone: 'neutral' as const },
];
export const CONCLUSIONS = [
  { value: 'PASS', label: 'Đạt / PASS', tone: 'ok' as const }, { value: 'FAIL', label: 'Không đạt / FAIL', tone: 'bad' as const },
  { value: 'HOLD', label: 'Tạm giữ / HOLD', tone: 'warn' as const }, { value: 'N/A', label: 'N/A', tone: 'neutral' as const },
];
export const optionsOf = (c: Component) => c.options?.length ? c.options : c.type === 'passfail' ? PASSFAIL : c.type === 'conclusion' ? CONCLUSIONS : [];

export interface FlatField { comp: Component; parents: Component[] }
export function walk(comps: Component[], fn: (c: Component, parents: Component[]) => void, parents: Component[] = []) {
  for (const c of comps) { fn(c, parents); if (c.children) walk(c.children, fn, [...parents, c]); }
}
export interface Index { fields: Map<string, FlatField>; cols: Map<string, { table: Component; col: Component }>; byKey: Map<string, string>; order: Component[] }
const idxCache = new WeakMap<FormSchema, Index>();
export function indexForm(form: FormSchema): Index {
  const hit = idxCache.get(form); if (hit) return hit;
  const ix: Index = { fields: new Map(), cols: new Map(), byKey: new Map(), order: [] };
  walk(form.components, (comp, parents) => {
    ix.fields.set(comp.id, { comp, parents }); ix.byKey.set(comp.key, comp.id); ix.order.push(comp);
    comp.columns?.forEach(col => { ix.cols.set(`${comp.id}.${col.id}`, { table: comp, col }); ix.byKey.set(`${comp.key}.${col.key}`, `${comp.id}.${col.id}`); });
  });
  idxCache.set(form, ix); return ix;
}

export const CONTEXT_FIELDS: { ref: string; label: string; type: VType }[] = [
  { ref: 'po.code', label: 'Số PO', type: 'string' }, { ref: 'po.product', label: 'Sản phẩm', type: 'string' }, { ref: 'po.productType', label: 'Loại sản phẩm', type: 'string' },
  { ref: 'po.factory', label: 'Nhà máy', type: 'string' }, { ref: 'po.factoryFull', label: 'Tên đầy đủ nhà máy', type: 'string' }, { ref: 'po.buyer', label: 'Khách hàng', type: 'string' },
  { ref: 'po.qty', label: 'Tổng số lượng PO', type: 'number' }, { ref: 'po.etd', label: 'ETD', type: 'string' }, { ref: 'po.itemCodes', label: 'Các mã hàng', type: 'string' }, { ref: 'po.allCodes', label: 'Tất cả số PO của phiếu', type: 'string' },
  { ref: 'inspection.code', label: 'Mã phiếu', type: 'string' }, { ref: 'inspection.dueDate', label: 'Hạn hoàn thành', type: 'string' }, { ref: 'inspection.assignedDate', label: 'Ngày giao', type: 'string' },
  { ref: 'user.name', label: 'Người kiểm tra', type: 'string' }, { ref: 'inspection.createdBy', label: 'Người giao', type: 'string' },
];
export const LINE_FIELDS = [
  { ref: 'line.po', label: 'Số PO' }, { ref: 'line.no', label: 'STT dòng PO' }, { ref: 'line.code', label: 'Mã hàng' }, { ref: 'line.name', label: 'Tên hàng' }, { ref: 'line.qty', label: 'Số lượng' }, { ref: 'line.unit', label: 'Đơn vị' }, { ref: 'line.part', label: 'Nhóm chi tiết' },
];

export function compVType(c: Component): VType {
  if (c.type === 'number' || c.type === 'decimal') return 'number';
  if (c.type === 'calc') return c.unit || c.decimals != null ? 'number' : 'any';
  if (c.type === 'yesno') return 'bool';
  if (isPhoto(c) || c.type === 'multiselect' || c.type === 'checkbox') return 'any';
  // Lựa chọn có thể mang giá trị số ("5B" không, "2.5" có) nên không ép kiểu.
  if (isChoice(c)) return 'any';
  return 'string';
}

/** Đổi công thức lưu trữ (theo ID) sang dạng người dùng đọc (theo mã) và ngược lại. */
export function toDisplay(src: string, form: FormSchema, tableId?: string | null) {
  const ix = indexForm(form);
  return mapRefs(src, p => {
    const [a, b] = p.split('.');
    if (a === 'row' && tableId) return `row.${ix.cols.get(`${tableId}.${b}`)?.col.key ?? b}`;
    const c = ix.cols.get(p); if (c) return `${c.table.key}.${c.col.key}`;
    return ix.fields.get(p)?.comp.key ?? p;
  });
}
export function toStored(src: string, form: FormSchema, tableId?: string | null) {
  const ix = indexForm(form);
  return mapRefs(src, p => {
    const [a, b] = p.split('.');
    if (a === 'row' && tableId) { const col = ix.fields.get(tableId)?.comp.columns?.find(c => c.key === b); return `row.${col?.id ?? b}`; }
    return ix.byKey.get(p) ?? p;
  });
}

export const isGroup = (x: Cond | CondGroup): x is CondGroup => 'items' in x;
export function condOperands(g: CondGroup | null | undefined, out: Operand[] = []): Operand[] {
  g?.items.forEach(i => { if (isGroup(i)) condOperands(i, out); else { out.push(i.left); if (i.right) out.push(i.right); if (i.right2) out.push(i.right2); } });
  return out;
}

export const RESERVED = ['row', 'po', 'line', 'user', 'inspection', 'constructor', 'prototype', '__proto__'];
export interface DefIssue { level: 'error' | 'warn'; where: string; target?: string; ruleId?: string; message: string }

/** Kiểm tra toàn bộ cấu hình trước khi gửi duyệt/phát hành. */
export function validateDefinition(def: Definition, opt: { catalogs?: string[] } = {}): DefIssue[] {
  const out: DefIssue[] = []; const form = def.form; const ix = indexForm(form);
  const err = (where: string, message: string, target?: string, ruleId?: string) => out.push({ level: 'error', where, message, target, ruleId });
  const warn = (where: string, message: string, target?: string) => out.push({ level: 'warn', where, message, target });
  const ids = new Set<string>(), keys = new Set<string>(), ctx = new Set(CONTEXT_FIELDS.map(c => c.ref));
  if (!ix.order.some(c => isInput(c) || isGrid(c))) err('Biểu mẫu', 'Mẫu phiếu chưa có trường nhập liệu nào');
  const idRe = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

  const typeOf = (tableId?: string | null) => (p: string[]): VType => {
    const full = p.join('.');
    if (p[0] === 'row') { const c = tableId && ix.cols.get(`${tableId}.${p[1]}`); return c ? compVType(c.col) : 'any'; }
    if (ix.cols.has(full)) return 'list';
    const f = ix.fields.get(full); if (f) return isGrid(f.comp) ? 'list' : compVType(f.comp);
    return CONTEXT_FIELDS.find(c => c.ref === full)?.type ?? 'any';
  };
  const checkRef = (p: string[], tableId: string | null | undefined): string | null => {
    const full = p.join('.');
    if (p[0] === 'row') return !tableId ? '{row...} chỉ dùng được trong bảng' : ix.cols.has(`${tableId}.${p[1]}`) ? null : `Không tìm thấy cột {${full}}`;
    if (ctx.has(full) || ix.cols.has(full)) return null;
    const f = ix.fields.get(full);
    return f && (isInput(f.comp) || isGrid(f.comp)) ? null : `Không tìm thấy trường {${full}}`;
  };
  const checkExpr = (src: string, where: string, tableId?: string | null, target?: string, ruleId?: string) => {
    try {
      const ast = compile(src); let bad = false;
      for (const p of refsOf(ast)) { const m = checkRef(p, tableId); if (m) { err(where, m, target, ruleId); bad = true; } }
      if (!bad) { const es: string[] = []; typeCheck(ast, typeOf(tableId), es); es.forEach(m => err(where, m, target, ruleId)); }
    } catch (e) { err(where, e instanceof ExprError ? e.message : 'Công thức không hợp lệ', target, ruleId); }
  };
  const checkOperand = (o: Operand | undefined, where: string, tableId?: string | null, target?: string, ruleId?: string) => {
    if (!o) return err(where, 'Thiếu giá trị so sánh', target, ruleId);
    if (o.kind === 'expr') return checkExpr(o.expr, where, tableId, target, ruleId);
    if (o.kind === 'const') { if (o.value === '' || o.value == null) err(where, 'Chưa nhập giá trị so sánh', target, ruleId); return; }
    if (o.kind === 'agg') { if (!ix.cols.has(`${o.table}.${o.col}`)) err(where, 'Cột dùng để tổng hợp không còn tồn tại', target, ruleId); else if (['COUNTIF', 'SUMIF', 'RATE'].includes(o.fn) && !o.where) err(where, `Hàm ${o.fn} cần điều kiện đếm`, target, ruleId); return; }
    const m = !o.ref ? 'Chưa chọn trường' : checkRef(o.kind === 'row' ? ['row', o.ref] : o.ref.split('.'), tableId); if (m) err(where, m, target, ruleId);
  };
  const checkGroup = (g: CondGroup | null | undefined, where: string, tableId?: string | null, target?: string, ruleId?: string) => g?.items.forEach(i => {
    if (isGroup(i)) return checkGroup(i, where, tableId, target, ruleId);
    checkOperand(i.left, where, tableId, target, ruleId);
    if (!['empty', 'notempty'].includes(i.cmp)) checkOperand(i.right, where, tableId, target, ruleId);
    if (['between', 'outside'].includes(i.cmp)) checkOperand(i.right2, where, tableId, target, ruleId);
  });

  const checkComp = (c: Component, table?: Component) => {
    const where = table ? `${table.label || table.key} › ${c.label || c.key}` : c.label || c.key; const target = table?.id ?? c.id; const tid = table?.id;
    const gid = table ? `${table.id}.${c.id}` : c.id, gkey = table ? `${table.id}.${c.key}` : c.key;
    if (!idRe.test(c.id) || RESERVED.includes(c.id)) err(where, `ID không hợp lệ: ${c.id}`, target);
    if (ids.has(gid)) err(where, `Trùng ID ${c.id}`, target); ids.add(gid);
    if (!idRe.test(c.key) || RESERVED.includes(c.key)) err(where, `Mã trường "${c.key}" không hợp lệ (chữ không dấu, số, gạch dưới; không dùng tên hệ thống)`, target);
    if (keys.has(gkey)) err(where, `Trùng mã trường "${c.key}"`, target); keys.add(gkey);
    if (!has(INPUT_TYPES, c.type) && !has(STATIC_TYPES, c.type) && !has(CONTAINER_TYPES, c.type) && !has(GRID_TYPES, c.type)) err(where, `Loại thành phần không hỗ trợ: ${c.type}`, target);
    if (!c.label && !['divider', 'paragraph', 'guide', 'group'].includes(c.type)) err(where, 'Chưa đặt tên', target);
    if (['select', 'multiselect', 'radio', 'checkbox'].includes(c.type) && !c.options?.length && !c.catalog) err(where, 'Chưa có danh sách lựa chọn hoặc danh mục', target);
    if (c.type === 'reference' && c.refType === 'catalog' && !c.catalog) err(where, 'Chưa chọn danh mục', target);
    if (c.catalog && opt.catalogs && !opt.catalogs.includes(c.catalog)) err(where, `Danh mục ${c.catalog} không tồn tại`, target);
    if (c.options) { const vs = c.options.map(o => o.value); if (vs.some(v => !v)) err(where, 'Có lựa chọn chưa nhập giá trị', target); if (new Set(vs).size !== vs.length) err(where, 'Danh sách lựa chọn bị trùng giá trị', target); }
    if (c.min != null && c.max != null && c.min > c.max) err(where, 'Giá trị nhỏ nhất lớn hơn giá trị lớn nhất', target);
    if (c.type === 'calc' && !c.formula && !def.rules.some(r => [...r.then, ...r.else].some(a => a.type === 'setValue' && a.target === gid))) err(where, 'Trường tính toán chưa có công thức', target);
    if (c.formula) checkExpr(c.formula, `${where} (công thức)`, tid, target);
    if (typeof c.default === 'string' && c.default.startsWith('=')) checkExpr(c.default.slice(1), `${where} (giá trị mặc định)`, tid, target);
    c.validations?.forEach(v => { checkExpr(v.expr, `${where} (quy tắc hợp lệ)`, tid, target); if (!v.message) err(where, 'Quy tắc hợp lệ chưa có thông báo lỗi', target); });
    checkGroup(c.visibleWhen, `${where} (điều kiện hiện)`, tid, target); checkGroup(c.requiredWhen, `${where} (điều kiện bắt buộc)`, tid, target);
    if (c.source && !(table ? c.source.startsWith('line.') || ctx.has(c.source) : ctx.has(c.source))) err(where, `Nguồn dữ liệu không hợp lệ: ${c.source}`, target);
    if (has(GRID_TYPES, c.type)) {
      if (table) return err(where, 'Không hỗ trợ bảng lồng trong bảng', target);
      if (!c.columns?.length) err(where, 'Bảng chưa có cột', target);
      if ((c.rowSource ?? 'none') === 'fixed' && !c.fixedRows?.length) err(where, 'Bảng dùng dòng cố định nhưng chưa có dòng nào', target);
      if ((c.rowSource ?? 'none') === 'none' && c.allowAdd === false) err(where, 'Bảng không có dòng cố định và không cho thêm dòng', target);
      if (c.columns?.some(x => isStatic(x) || isContainer(x) || x.type === 'conclusion')) err(where, 'Cột có kiểu không được hỗ trợ trong bảng', target);
      c.columns?.forEach(col => checkComp(col, c));
    }
  };
  ix.order.forEach(c => checkComp(c));

  const colOk = (t: string) => ix.cols.has(t), fieldOk = (t: string) => ix.fields.has(t);
  const rids = new Set<string>();
  def.rules.forEach(r => {
    const w = `Quy tắc “${r.name || r.id}”`; if (rids.has(r.id)) err(w, 'Trùng ID quy tắc', undefined, r.id); rids.add(r.id);
    if (r.table && !ix.fields.get(r.table)?.comp.columns) err(w, 'Bảng áp dụng không còn tồn tại', undefined, r.id);
    if (!r.when.items.length) err(w, 'Chưa có điều kiện IF', undefined, r.id);
    if (!r.then.length && !r.else.length) err(w, 'Chưa có hành động', undefined, r.id);
    checkGroup(r.when, w, r.table, undefined, r.id);
    [...r.then, ...r.else].forEach(a => {
      if ('target' in a && (a.target || !['error', 'warn'].includes(a.type))) {
        const t = a.target || '';
        if (!(fieldOk(t) || colOk(t))) err(w, 'Hành động trỏ tới trường không tồn tại', undefined, r.id);
        else if (colOk(t) && r.table !== t.split('.')[0]) err(w, 'Hành động trên cột chỉ dùng cho quy tắc theo dòng của chính bảng đó', undefined, r.id);
        else if (a.type === 'requirePhoto' && !isPhoto((ix.cols.get(t)?.col ?? ix.fields.get(t)!.comp))) err(w, 'Yêu cầu ảnh phải trỏ tới trường ảnh', undefined, r.id);
        else if (a.type === 'setValue') {
          const c = ix.cols.get(t)?.col ?? ix.fields.get(t)!.comp;
          if (c.formula) err(w, `Trường “${c.label}” đã có công thức, không gán thêm bằng quy tắc`, undefined, r.id);
          if (r.table && fieldOk(t)) err(w, 'Quy tắc theo dòng không gán được trường ngoài bảng; hãy dùng quy tắc chung với hàm đếm', undefined, r.id);
        }
      }
      if (a.type === 'setValue') checkOperand(a.value, w, r.table, undefined, r.id);
      if ('message' in a && ['error', 'warn', 'blockSubmit', 'notifyLead'].includes(a.type) && !a.message) err(w, 'Hành động chưa có nội dung thông báo', undefined, r.id);
      if (a.type === 'proposeNcr' && !a.title) err(w, 'NCR chưa có tiêu đề', undefined, r.id);
    });
  });
  if (!out.some(i => i.level === 'error')) { const cyc = findCycle(def); if (cyc) err('Công thức', `Vòng lặp công thức: ${cyc.map(id => ix.cols.get(id)?.col.label ?? ix.fields.get(id)?.comp.label ?? id).join(' → ')}`, cyc[0].split('.')[0]); }

  const wf = def.workflow;
  if (!wf.levels.length) err('Luồng duyệt', 'Cần ít nhất một cấp duyệt');
  wf.levels.forEach(l => { if (!l.name) err('Luồng duyệt', 'Cấp duyệt chưa có tên'); if (l.approver.type !== 'creator' && !l.approver.value) err('Luồng duyệt', `Cấp “${l.name}” chưa chọn người duyệt`); checkGroup(l.condition, `Luồng duyệt › ${l.name}`); });
  if (wf.levels.length && wf.levels.every(l => l.condition?.items.length)) warn('Luồng duyệt', 'Mọi cấp đều có điều kiện; phiếu không khớp cấp nào sẽ do người giao phiếu duyệt');
  checkGroup(wf.approveCondition, 'Luồng duyệt › điều kiện duyệt'); wf.onApproved.forEach(a => checkGroup(a.condition, 'Luồng duyệt › sau khi duyệt'));
  if (!ix.order.some(c => c.type === 'conclusion')) warn('Biểu mẫu', 'Chưa có trường kết luận; phiếu sẽ không có kết quả PASS/FAIL để thống kê');
  return out;
}

// ── Đồ thị phụ thuộc: mỗi trường/cột là một nút; phụ thuộc gồm công thức, điều kiện hiện và quy tắc tác động lên nó ──
export function operandRefs(o: Operand | undefined, tableId?: string | null): string[] {
  if (!o) return [];
  if (o.kind === 'field') return [o.ref];
  if (o.kind === 'row') return tableId ? [`${tableId}.${o.ref}`] : [];
  if (o.kind === 'agg') return [`${o.table}.${o.col}`, ...(o.sumCol ? [`${o.table}.${o.sumCol}`] : [])];
  if (o.kind === 'expr') { try { return refsOf(compile(o.expr)).map(p => (p[0] === 'row' ? `${tableId}.${p[1]}` : p.join('.'))); } catch { return []; } }
  return [];
}
export interface Plan { order: string[]; cycle: string[] | null; setters: Map<string, { rule: Rule; action: any; branch: 'then' | 'else' }[]>; showers: Map<string, { rule: Rule; action: any; branch: 'then' | 'else' }[]> }
const planCache = new WeakMap<Definition, Plan>();
export function buildPlan(def: Definition): Plan {
  const hit = planCache.get(def); if (hit) return hit;
  const ix = indexForm(def.form); const deps = new Map<string, Set<string>>();
  const setters: Plan['setters'] = new Map(), showers: Plan['showers'] = new Map();
  for (const r of def.rules) if (r.enabled) for (const branch of ['then', 'else'] as const) for (const a of r[branch]) {
    const m = a.type === 'setValue' ? setters : a.type === 'show' || a.type === 'hide' ? showers : null;
    if (m) { const t = (a as any).target; if (!m.has(t)) m.set(t, []); m.get(t)!.push({ rule: r, action: a, branch }); }
  }
  const node = (id: string, c: Component, parents: Component[], tableId?: string) => {
    const d = new Set<string>(); const add = (o: Operand | undefined, t?: string | null) => operandRefs(o, t).forEach(x => d.add(x));
    if (c.formula) add({ kind: 'expr', expr: c.formula }, tableId);
    condOperands(c.visibleWhen).forEach(o => add(o, tableId));
    parents.forEach(p => d.add(p.id));
    if (tableId) d.add(`${tableId}#`);
    [...(setters.get(id) ?? []), ...(showers.get(id) ?? [])].forEach(({ rule, action }) => { condOperands(rule.when).forEach(o => add(o, rule.table)); add(action.value, rule.table); });
    deps.set(id, d);
  };
  ix.order.forEach(c => {
    const f = ix.fields.get(c.id)!;
    if (c.columns) { node(`${c.id}#`, { ...c, formula: undefined }, f.parents); const ds = deps.get(`${c.id}#`)!; (showers.get(c.id) ?? []).forEach(({ rule }) => condOperands(rule.when).forEach(o => operandRefs(o, rule.table).forEach(x => ds.add(x)))); c.columns.forEach(col => node(`${c.id}.${col.id}`, col, [], c.id)); deps.set(c.id, new Set(c.columns.map(col => `${c.id}.${col.id}`).concat(`${c.id}#`))); }
    else node(c.id, c, f.parents);
  });
  const order: string[] = [], state = new Map<string, 1 | 2>(); let cycle: string[] | null = null;
  const visit = (id: string, path: string[]) => {
    if (cycle || state.get(id) === 2 || !deps.has(id)) return;
    if (state.get(id) === 1) { cycle = [...path.slice(path.indexOf(id)), id]; return; }
    state.set(id, 1); for (const d of deps.get(id)!) visit(d, [...path, id]); state.set(id, 2); order.push(id);
  };
  for (const id of deps.keys()) visit(id, []);
  const plan = { order, cycle: cycle as string[] | null, setters, showers }; planCache.set(def, plan); return plan;
}
export const findCycle = (def: Definition) => buildPlan(def).cycle;

export const defaultWorkflow = (): Workflow => ({ levels: [{ id: 'l1', name: 'Lead QC duyệt', approver: { type: 'role', value: 'lead' }, condition: null }], requireExceptionIfOpenNcr: true, ncrMode: 'suggest', approveCondition: null, onApproved: [] });
export const emptyDefinition = (): Definition => ({ form: { schemaVersion: 1, components: [] }, rules: [], workflow: defaultWorkflow() });
let seq = 0;
export const newId = (p: string) => `${p}_${Date.now().toString(36).slice(-5)}${(seq++ % 1296).toString(36).padStart(2, '0')}${Math.floor(Math.random() * 46656).toString(36).padStart(3, '0')}`;
export const slugKey = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30).replace(/^(\d)/, 'f_$1') || 'truong';

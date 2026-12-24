import type { Answers, Action, Component, CondGroup, Context, Definition, Evaluation, Issue, Operand, Role, RowValue } from './types.ts';
import { and3, compare, compile, evaluate as evalNode, FUNCS, isBlank, or3, toNum, type Env } from './expr.ts';
import { buildPlan, indexForm, isChoice, isComputed, isContainer, isGrid, isGroup, isInput, isPhoto, isStatic, optionsOf } from './schema.ts';

const CMP: Record<string, string> = { eq: '=', ne: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=' };

export function makeEnv(values: Answers, ctx: Context, row?: RowValue): Env {
  return {
    get([a, b]) {
      if (a === 'row') return row && b ? row[b] : null;
      if (a === 'po' || a === 'inspection' || a === 'user') return b && Object.hasOwn(ctx[a] ?? {}, b) ? ctx[a][b] : null;
      const v = Object.hasOwn(values, a) ? values[a] : null;
      return b ? (Array.isArray(v) ? v.map(r => r?.[b] ?? null) : []) : v;
    },
    lookup(code, v) {
      const items = Object.hasOwn(ctx.catalogs, code) ? ctx.catalogs[code] : [];
      const n = toNum(v);
      if (n != null && items.some(i => i.upTo != null)) { const hit = [...items].filter(i => i.upTo != null).sort((x, y) => x.upTo! - y.upTo!).find(i => n <= i.upTo!); return hit ? toNum(hit.value) ?? hit.value : null; }
      return items.find(i => i.value === String(v))?.label ?? null;
    },
  };
}
const safe = (src: string, env: Env) => { try { return evalNode(compile(src), env); } catch { return null; } };

export function operandValue(o: Operand, env: Env): any {
  switch (o.kind) {
    case 'const': return o.value;
    case 'field': case 'context': return env.get(o.ref.split('.'));
    case 'row': return env.get(['row', o.ref]);
    case 'expr': return safe(o.expr, env);
    case 'agg': {
      const list = env.get([o.table, o.col]);
      if (o.fn === 'COUNTIF') return FUNCS.COUNTIF.f!([list, o.where ?? ''], env);
      if (o.fn === 'SUMIF') return FUNCS.SUMIF.f!([list, o.where ?? '', env.get([o.table, o.sumCol ?? o.col])], env);
      if (o.fn === 'RATE') { const n = FUNCS.COUNT.f!([list], env); return n ? (FUNCS.COUNTIF.f!([list, o.where ?? ''], env) / n) * 100 : null; }
      return FUNCS[o.fn].f!([list], env);
    }
  }
}
/** Logic ba giá trị: true / false / null (chưa đủ dữ liệu). */
export function testGroup(g: CondGroup | null | undefined, env: Env): boolean | null {
  if (!g || !g.items.length) return true;
  const rs = g.items.map(i => {
    if (isGroup(i)) return testGroup(i, env);
    const l = operandValue(i.left, env);
    if (i.cmp === 'empty') return isBlank(l);
    if (i.cmp === 'notempty') return !isBlank(l);
    const r = i.right ? operandValue(i.right, env) : null;
    if (i.cmp === 'between' || i.cmp === 'outside') { const b = and3([compare('>=', l, r), compare('<=', l, i.right2 ? operandValue(i.right2, env) : null)]); return b == null ? null : i.cmp === 'between' ? b : !b; }
    if (isBlank(l) || isBlank(r)) return null;
    if (i.cmp === 'in') { const set = (Array.isArray(r) ? r : String(r).split(/[,;\n]/)).map(x => String(x).trim()); return (Array.isArray(l) ? l : [l]).some(x => set.includes(String(x))); }
    if (i.cmp === 'contains') return Array.isArray(l) ? l.map(String).includes(String(r)) : String(l).toLowerCase().includes(String(r).toLowerCase());
    return compare(CMP[i.cmp], l, r);
  });
  return g.op === 'and' ? and3(rs) : or3(rs);
}
export const interpolate = (s: string, env: Env) => s.replace(/\{([^}]+)\}/g, (_, p) => { const v = env.get(p.trim().split('.')); return Array.isArray(v) ? v.filter(x => !isBlank(x)).join(', ') : String(v ?? '…'); });

/** Dựng các dòng của bảng: dòng cố định từ template, dòng theo PO, và dòng QC tự thêm. */
export function materializeRows(t: Component, raw: any, ctx: Context): RowValue[] {
  const given: RowValue[] = Array.isArray(raw) ? raw.filter(r => r && typeof r === 'object' && typeof r._id === 'string') : [];
  const byId = new Map(given.map(r => [r._id, r])); const src = t.rowSource ?? 'none'; const out: RowValue[] = []; const used = new Set<string>();
  const cols = t.columns ?? [];
  const build = (id: string, preset: Record<string, any>, line?: Record<string, any>) => {
    used.add(id); const g = byId.get(id); const r: RowValue = { _id: id };
    for (const c of cols) {
      const s = c.source ? (c.source.startsWith('line.') ? line?.[c.source.slice(5)] : (ctx as any)[c.source.split('.')[0]]?.[c.source.split('.')[1]]) : undefined;
      const base = preset[c.id] ?? s ?? c.default ?? null;
      r[c.id] = c.readonly && (preset[c.id] !== undefined || s !== undefined) ? base : g ? g[c.id] ?? null : base;
    }
    // Giá trị mặc định dạng công thức ("=...") chỉ tính lúc tạo dòng, sau đó người dùng sửa được.
    if (!g) for (const c of cols) if (typeof r[c.id] === 'string' && r[c.id] === c.default && c.default.startsWith('=')) r[c.id] = safe(c.default.slice(1), makeEnv({}, ctx, r)) ?? null;
    out.push(r);
  };
  if (src === 'fixed') t.fixedRows?.forEach(f => build(f.id, f.cells));
  if (src === 'poLines') ctx.lines.forEach((l, i) => build(`L_${l.id ?? i + 1}`, {}, l));
  if (src === 'none' || t.allowAdd) for (const g of given) if (!used.has(g._id)) build(g._id, {});
  return out;
}

export function initialAnswers(def: Definition, ctx: Context, today = new Date().toISOString().slice(0, 10)): Answers {
  const out: Answers = {};
  for (const c of indexForm(def.form).order) {
    if (isStatic(c) || isContainer(c) || isComputed(c)) continue;
    if (isGrid(c)) {
      const rows = materializeRows(c, [], ctx);
      const extra = (c.rowSource ?? 'none') === 'none' ? Math.max(0, (c.minRows ?? 0) - rows.length) : 0;
      for (let i = 0; i < extra; i++) rows.push(blankRow(c, `r_init_${i + 1}`));
      out[c.id] = rows; continue;
    }
    const s = c.source ? (ctx as any)[c.source.split('.')[0]]?.[c.source.split('.')[1]] : undefined;
    let v = s ?? c.default ?? null; if (typeof v === 'string' && v.startsWith('=')) v = safe(v.slice(1), makeEnv(out, ctx)); if (v === 'today') v = c.type === 'datetime' ? `${today}T08:00` : today;
    if (!isBlank(v)) out[c.id] = v;
  }
  return out;
}
export const blankRow = (t: Component, id: string): RowValue => ({ _id: id, ...Object.fromEntries((t.columns ?? []).filter(c => !isBlank(c.default) && !String(c.default).startsWith('=')).map(c => [c.id, c.default])) });

const isDate = (s: any, re: RegExp) => typeof s === 'string' && re.test(s) && !Number.isNaN(Date.parse(s.length <= 5 ? `2000-01-01T${s}` : s));
function invalid(c: Component, v: any): string | null {
  if (isBlank(v)) return null;
  if (c.type === 'number' || c.type === 'decimal') {
    const n = toNum(v); if (n == null) return 'Phải là số';
    if (c.type === 'number' && c.decimals == null && !Number.isInteger(n)) return 'Phải là số nguyên';
    if (c.decimals != null && Math.abs(Number(n.toFixed(c.decimals)) - n) > 1e-9) return `Tối đa ${c.decimals} chữ số thập phân`;
    if (c.min != null && n < c.min) return `Nhỏ nhất là ${c.min}${c.unit ? ` ${c.unit}` : ''}`;
    if (c.max != null && n > c.max) return `Lớn nhất là ${c.max}${c.unit ? ` ${c.unit}` : ''}`;
  }
  if (c.type === 'date' && !isDate(v, /^\d{4}-\d\d-\d\d$/)) return 'Ngày không hợp lệ';
  if (c.type === 'time' && !isDate(v, /^\d\d:\d\d$/)) return 'Giờ không hợp lệ';
  if (c.type === 'datetime' && !isDate(v, /^\d{4}-\d\d-\d\dT\d\d:\d\d/)) return 'Ngày giờ không hợp lệ';
  if (['text', 'textarea'].includes(c.type)) { const n = String(v).length; if (c.min != null && n < c.min) return `Tối thiểu ${c.min} ký tự`; if (c.max != null && n > c.max) return `Tối đa ${c.max} ký tự`; }
  if (isPhoto(c) && Array.isArray(v) && c.maxPhotos && v.length > c.maxPhotos) return `Tối đa ${c.maxPhotos} ảnh`;
  return null;
}
const badOption = (c: Component, v: any, ctx: Context) => {
  if (isBlank(v) || !isChoice(c) || c.formula) return false;
  const opts = c.catalog && !c.options?.length ? ctx.catalogs[c.catalog]?.map(i => i.value) : optionsOf(c).map(o => o.value);
  return !!opts && (Array.isArray(v) ? v : [v]).some(x => !opts.includes(String(x)));
};

export interface FullEvaluation extends Evaluation { locked: Set<string>; needPhotos: Map<string, number> }

/** Tính toàn bộ phiếu. Web gọi để phản hồi ngay, API gọi lại để ra kết quả chính thức. */
export function evaluateForm(def: Definition, answers: Answers, ctx: Context): FullEvaluation {
  const ix = indexForm(def.form), plan = buildPlan(def);
  const values: Answers = {}, hidden = new Set<string>(), locked = new Set<string>();
  const env = makeEnv(values, ctx); const rowEnv = (r: RowValue) => makeEnv(values, ctx, r);

  const shown = (c: Component, id: string, e: Env): boolean => {
    let vis = c.visibleWhen?.items.length ? testGroup(c.visibleWhen, e) === true : true;
    const rs = plan.showers.get(id);
    if (rs) {
      if (!c.visibleWhen?.items.length && rs.some(x => x.action.type === 'show')) vis = false; // có quy tắc "hiện" → mặc định ẩn
      for (const { rule, action, branch } of rs) { const t = testGroup(rule.when, e); if (t != null && t === (branch === 'then')) vis = action.type === 'show'; }
    }
    return vis;
  };
  const assign = (c: Component, id: string, raw: any, e: Env, lockKey: string) => {
    let v = c.formula ? safe(c.formula, e) : c.type === 'calc' ? null : raw;
    if (c.formula && typeof v === 'number' && c.decimals != null) v = FUNCS.ROUND.f!([v, c.decimals], e);
    if (c.formula) locked.add(lockKey);
    for (const { rule, action, branch } of plan.setters.get(id) ?? []) { const t = testGroup(rule.when, e); if (t != null && t === (branch === 'then')) { v = operandValue(action.value, e); locked.add(lockKey); } }
    if ((c.type === 'number' || c.type === 'decimal') && !isBlank(v)) v = toNum(v) ?? v;
    return v ?? null;
  };
  const parentHidden = (id: string) => ix.fields.get(id)!.parents.some(p => hidden.has(p.id));

  if (!plan.cycle) for (const id of plan.order) {
    if (id.endsWith('#')) {
      const tid = id.slice(0, -1), t = ix.fields.get(tid)!.comp;
      const vis = !parentHidden(tid) && shown(t, tid, env); if (!vis) hidden.add(tid);
      values[tid] = vis ? materializeRows(t, answers[tid], ctx) : []; continue;
    }
    const cc = ix.cols.get(id);
    if (cc) {
      for (const r of values[cc.table.id] as RowValue[]) {
        const e = rowEnv(r), k = `${id}#${r._id}`;
        if (!shown(cc.col, id, e)) { hidden.add(k); r[cc.col.id] = null; } else r[cc.col.id] = assign(cc.col, id, r[cc.col.id], e, k);
      }
      continue;
    }
    const f = ix.fields.get(id)!; if (isGrid(f.comp)) continue;
    if (parentHidden(id) || !shown(f.comp, id, env)) { hidden.add(id); if (isInput(f.comp)) values[id] = null; continue; }
    if (isInput(f.comp)) {
      const s = f.comp.readonly && f.comp.source ? env.get(f.comp.source.split('.')) : undefined;
      values[id] = assign(f.comp, id, s ?? answers[id], env, id);
    }
  }

  // ── Bắt buộc, hợp lệ, cảnh báo ──
  const required = new Set<string>(), needPhotos = new Map<string, number>(), issues: Issue[] = [], ncr: Evaluation['ncr'] = [], alerts: string[] = [];
  const reqMsg = new Map<string, string>();
  const runActions = (acts: Action[], r: { id: string; table?: string | null }, e: Env, row?: RowValue) => acts.forEach(a => {
    const t = 'target' in a ? a.target : undefined; const isCol = !!t && t.includes('.'); const key = t ? (isCol ? `${t}#${row?._id}` : t) : '';
    const at = t ? { field: t.split('.')[0], col: isCol ? t.split('.')[1] : undefined, row: isCol ? row?._id : undefined } : { field: r.table ?? undefined, row: row?._id };
    if (a.type === 'require') { required.add(key); if (a.message) reqMsg.set(key, a.message); }
    else if (a.type === 'requirePhoto') { required.add(key); needPhotos.set(key, Math.max(a.min || 1, needPhotos.get(key) ?? 0)); if (a.message) reqMsg.set(key, a.message); }
    else if (a.type === 'error' || a.type === 'warn') issues.push({ level: a.type, kind: 'rule', ...at, message: interpolate(a.message, e) });
    else if (a.type === 'blockSubmit') issues.push({ level: 'error', kind: 'block', ...at, message: interpolate(a.message, e) });
    else if (a.type === 'proposeNcr') ncr.push({ ruleId: r.id, severity: a.severity, title: interpolate(a.title, e), row: row?._id });
    else if (a.type === 'notifyLead') alerts.push(interpolate(a.message, e));
  });
  for (const r of def.rules) {
    if (!r.enabled) continue;
    if (r.table) { if (!hidden.has(r.table)) for (const row of (values[r.table] ?? []) as RowValue[]) { const e = rowEnv(row), t = testGroup(r.when, e); if (t != null) runActions(t ? r.then : r.else, r, e, row); } }
    else { const t = testGroup(r.when, env); if (t != null) runActions(t ? r.then : r.else, r, env); }
  }

  let done = 0, total = 0;
  const check = (c: Component, key: string, v: any, e: Env, at: Pick<Issue, 'field' | 'row' | 'col'>) => {
    if (hidden.has(key) || !isInput(c)) return;
    if (c.required || (c.requiredWhen?.items.length && testGroup(c.requiredWhen, e) === true)) required.add(key);
    const need = Math.max(isPhoto(c) ? c.minPhotos ?? 0 : 0, needPhotos.get(key) ?? 0);
    if (need && required.has(key)) needPhotos.set(key, need);
    if (required.has(key)) {
      total++; const n = isPhoto(c) && Array.isArray(v) ? v.length : 0;
      if (isBlank(v)) issues.push({ level: 'error', kind: 'required', ...at, message: reqMsg.get(key) ?? (isPhoto(c) ? `Cần ít nhất ${need || 1} ảnh` : c.type === 'signature' ? 'Chưa ký' : isComputed(c) ? 'Chưa đủ dữ liệu để tính' : 'Chưa nhập') });
      else if (isPhoto(c) && n < need) issues.push({ level: 'error', kind: 'required', ...at, message: `Cần ít nhất ${need} ảnh, hiện có ${n}` });
      else done++;
    }
    const bad = invalid(c, v) ?? (badOption(c, v, ctx) ? 'Giá trị không nằm trong danh sách' : null);
    if (bad) issues.push({ level: 'error', kind: 'invalid', ...at, message: bad });
    c.validations?.forEach(x => { if (safe(x.expr, e) === false) issues.push({ level: x.level ?? 'error', kind: 'invalid', ...at, message: x.message }); });
  };
  for (const c of ix.order) {
    if (isGrid(c)) {
      if (hidden.has(c.id)) continue; const rows = values[c.id] as RowValue[]; const need = Math.max(c.minRows ?? 0, c.required || required.has(c.id) ? 1 : 0);
      if (rows.length < need) issues.push({ level: 'error', kind: 'required', field: c.id, message: `Cần ít nhất ${need} dòng` });
      if (c.maxRows && rows.length > c.maxRows) issues.push({ level: 'error', kind: 'invalid', field: c.id, message: `Tối đa ${c.maxRows} dòng` });
      for (const r of rows) for (const col of c.columns ?? []) check(col, `${c.id}.${col.id}#${r._id}`, r[col.id], rowEnv(r), { field: c.id, row: r._id, col: col.id });
    } else check(c, c.id, values[c.id], env, { field: c.id });
  }
  if (plan.cycle) issues.push({ level: 'error', kind: 'rule', message: 'Mẫu phiếu có vòng lặp công thức' });
  const concl = ix.order.find(c => c.type === 'conclusion');
  return { values, hidden, locked, required, needPhotos, issues, ncr, alerts, result: concl ? values[concl.id] ?? null : null, progress: { done, total } };
}

export const canView = (c: Component, role: Role) => role === 'admin' || !c.viewRoles?.length || c.viewRoles.includes(role);
export const canEdit = (c: Component, role: Role) => canView(c, role) && (role === 'admin' || !c.editRoles?.length || c.editRoles.includes(role));

const clean = (c: Component, v: any): any => {
  if (v == null) return null;
  if (isPhoto(c)) return Array.isArray(v) ? v.filter(p => p && typeof p.id === 'string').slice(0, 60).map(p => ({ id: p.id, caption: String(p.caption ?? '').slice(0, 500), takenAt: p.takenAt ? String(p.takenAt).slice(0, 40) : undefined })) : null;
  if (c.type === 'signature') return typeof v === 'object' && typeof v.id === 'string' ? { id: v.id, name: String(v.name ?? '').slice(0, 120), at: String(v.at ?? '').slice(0, 40) } : null;
  if (Array.isArray(v)) return ['multiselect', 'checkbox'].includes(c.type) ? v.slice(0, 200).map(x => String(x).slice(0, 300)) : null;
  if (typeof v === 'object') return null;
  if (c.type === 'yesno') return typeof v === 'boolean' ? v : null;
  return typeof v === 'string' ? v.slice(0, 10000) : v;
};
/** Backend: chỉ nhận trường có trong template và người dùng được sửa; phần còn lại giữ giá trị trên server. */
export function mergeAnswers(def: Definition, incoming: Answers, prev: Answers, role: Role): Answers {
  const out: Answers = {}; const inc = incoming && typeof incoming === 'object' ? incoming : {};
  for (const { comp: c, parents } of indexForm(def.form).fields.values()) {
    if (isStatic(c) || isContainer(c) || isComputed(c)) continue;
    const ok = canEdit(c, role) && parents.every(p => canEdit(p, role));
    if (!ok || !Object.hasOwn(inc, c.id)) { if (Object.hasOwn(prev, c.id)) out[c.id] = prev[c.id]; continue; }
    if (isGrid(c)) {
      const old = new Map((Array.isArray(prev[c.id]) ? prev[c.id] : []).map((r: RowValue) => [r._id, r])); const seen = new Set<string>();
      out[c.id] = (Array.isArray(inc[c.id]) ? inc[c.id] : []).slice(0, 1000).filter((r: any) => r && typeof r._id === 'string' && /^[\w-]{1,60}$/.test(r._id) && !seen.has(r._id) && seen.add(r._id)).map((r: any) => {
        const o: any = old.get(r._id) ?? {}; const n: RowValue = { _id: r._id };
        for (const col of c.columns ?? []) if (!isComputed(col)) { const v = canEdit(col, role) ? clean(col, r[col.id]) : o[col.id] ?? null; if (v != null) n[col.id] = v; }
        return n;
      });
    } else { const v = clean(c, inc[c.id]); if (v != null) out[c.id] = v; }
  }
  return out;
}
export function stripForRole(def: Definition, data: Answers, role: Role): Answers {
  const out: Answers = {};
  for (const { comp: c, parents } of indexForm(def.form).fields.values()) {
    if (!Object.hasOwn(data, c.id) || !canView(c, role) || !parents.every(p => canView(p, role))) continue;
    const no = (c.columns ?? []).filter(col => !canView(col, role)).map(col => col.id);
    out[c.id] = no.length && Array.isArray(data[c.id]) ? data[c.id].map((r: any) => Object.fromEntries(Object.entries(r).filter(([k]) => !no.includes(k)))) : data[c.id];
  }
  return out;
}
/** Mọi tệp (ảnh, chữ ký) mà phiếu tham chiếu tới. */
export function collectMedia(def: Definition, values: Answers): { id: string; field: string; col?: string; row?: string; caption: string; label: string; signature?: boolean }[] {
  const out: ReturnType<typeof collectMedia> = [];
  const push = (c: Component, v: any, at: { field: string; col?: string; row?: string }, label: string) => {
    if (isPhoto(c) && Array.isArray(v)) v.forEach(p => out.push({ id: p.id, ...at, caption: p.caption ?? '', label }));
    if (c.type === 'signature' && v?.id) out.push({ id: v.id, ...at, caption: v.name ?? '', label, signature: true });
  };
  for (const c of indexForm(def.form).order) {
    if (isGrid(c)) (values[c.id] ?? []).forEach((r: RowValue, i: number) => { const t = c.columns?.find(x => ['text', 'textarea'].includes(x.type) || x.type === 'select'); c.columns?.forEach(col => push(col, r[col.id], { field: c.id, col: col.id, row: r._id }, `${t && r[t.id] ? r[t.id] : `${c.label} #${i + 1}`}`)); });
    else push(c, values[c.id], { field: c.id }, c.label);
  }
  return out;
}
/** So sánh dữ liệu để hiện xung đột và lịch sử. */
export function diffAnswers(def: Definition, a: Answers, b: Answers): { field: string; label: string; a: any; b: any }[] {
  const norm = (v: any) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => !isBlank(y)).sort(([p], [q]) => (p < q ? -1 : 1))) : x)) ?? 'null';
  return indexForm(def.form).order.filter(c => (isInput(c) || isGrid(c)) && !isComputed(c) && norm(isBlank(a[c.id]) ? null : a[c.id]) !== norm(isBlank(b[c.id]) ? null : b[c.id])).map(c => ({ field: c.id, label: c.label, a: a[c.id], b: b[c.id] }));
}

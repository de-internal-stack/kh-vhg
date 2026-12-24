// Nghiệp vụ chính: context, lưu/nộp/duyệt phiếu, snapshot, NCR. Backend là nơi ra kết quả chính thức.
import { collectMedia, evaluateForm, indexForm, isComputed, isGrid, isInput, isPhoto, mergeAnswers, stripForRole, testGroup, makeEnv, toNum, isBlank, type Answers, type Context, type Definition, type FullEvaluation } from '@vhg/shared';
import { one, rows, J, type Q } from './db.ts';
import { audit, bad, can, conflict, forbidden, HttpError, notFound, notify, scope, sha, stable, usersWith, type User } from './lib.ts';

export const defOf = (v: any): Definition => ({ form: v.form_schema, rules: v.rule_definitions, workflow: v.workflow_definition });
const defCache = new Map<string, Definition>();
export async function versionDef(q: Q, id: string): Promise<Definition> {
  const hit = defCache.get(id); if (hit) return hit;
  const v = await one(q, 'select * from template_versions where id=$1', [id]); if (!v) throw notFound('Không tìm thấy phiên bản mẫu');
  const d = defOf(v); if (['published', 'archived'].includes(v.status)) { if (defCache.size > 300) defCache.clear(); defCache.set(id, d); } return d;
}
const catalogsIn = (def: Definition) => { const s = new Set<string>(); const add = (c: any) => { if (c.catalog) s.add(c.catalog); }; for (const c of indexForm(def.form).order) { add(c); c.columns?.forEach(add); } for (const m of J(def).matchAll(/LOOKUP\([^"\\]*\\"([^"\\]+)\\"/g)) s.add(m[1]); return [...s]; };

/** Dữ liệu PO và danh mục được chụp lại lúc giao phiếu để QC làm offline và để lịch sử không đổi. */
export async function buildContext(q: Q, def: Definition, poIds: number[], insp: { code: string; dueDate: string; createdBy: string }, inspector: { id: string; name: string }): Promise<Context> {
  const pos = await rows(q, 'select po.*, f.name factory, f.full_name factory_full from purchase_orders po join factories f on f.id=po.factory_id where po.id=any($1) order by array_position($1,po.id)', [poIds]);
  if (pos.length !== poIds.length) throw bad('PO không tồn tại');
  const lines = await rows(q, 'select l.*, p.code po from po_lines l join purchase_orders p on p.id=l.po_id where po_id=any($1) order by array_position($1,po_id), no', [poIds]);
  const P = pos.map(p => { const ls = lines.filter(l => l.po_id === p.id); return { id: p.id, code: p.code, product: p.product, productType: p.product_type ?? '', factory: p.factory, factoryFull: p.factory_full || p.factory, buyer: p.buyer, etd: p.etd ?? '', qty: ls.reduce((a, l) => a + l.qty, 0), itemCodes: ls.map(l => l.code).join(', ') }; });
  const catalogs: Context['catalogs'] = {}; const codes = catalogsIn(def);
  for (const c of codes) catalogs[c] = [];
  for (const i of await rows(q, 'select * from catalog_items where catalog_code=any($1) and active order by sort,id', [codes])) catalogs[i.catalog_code].push({ value: i.value, label: i.label, upTo: i.up_to, tone: i.tone ?? undefined });
  const refs = new Set<string>(); for (const c of indexForm(def.form).order) for (const x of [c, ...(c.columns ?? [])]) if (x.type === 'reference' && x.refType) refs.add(x.refType);
  if (refs.has('factory')) catalogs['@factory'] = (await rows(q, 'select name from factories where active order by name')).map(r => ({ value: r.name, label: r.name }));
  if (refs.has('product')) catalogs['@product'] = (await rows(q, 'select code,name from products where active order by code limit 1000')).map(r => ({ value: r.code, label: `${r.code} – ${r.name}` }));
  if (refs.has('user')) catalogs['@user'] = (await rows(q, "select name from users where active and role_id in('qc','lead') order by name")).map(r => ({ value: r.name, label: r.name }));
  const first = P[0];
  return { po: { ...first, qty: P.reduce((a, p) => a + p.qty, 0), itemCodes: P.map(p => p.itemCodes).filter(Boolean).join(', '), allCodes: P.map(p => p.code).join(', ') }, pos: P, lines: lines.map(l => ({ id: l.id, po: l.po, no: l.no, code: l.code, name: l.name, qty: l.qty, unit: l.unit, part: l.part ?? '' })), inspection: { code: insp.code, dueDate: insp.dueDate, assignedDate: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), createdBy: insp.createdBy }, user: { id: inspector.id, name: inspector.name }, catalogs };
}

export async function loadInspection(q: Q, u: User, id: string, lock = false) {
  const params: any[] = [id]; const s = scope(u, params);
  const i = await one(q, `select i.* from inspections i where i.id=$1 and ${s.insp}${lock ? ' for update of i' : ''}`, params);
  if (!i) throw notFound('Không tìm thấy phiếu hoặc bạn không có quyền xem'); return i;
}
export const EDITABLE = ['assigned', 'draft', 'returned'];
export const canEditInsp = (u: User, i: any) => EDITABLE.includes(i.status) && (u.role === 'admin' || (i.assigned_to === u.id && can(u, 'inspection.perform')) || (i.created_by === u.id && can(u, 'inspection.assign') && can(u, 'inspection.perform')));
export function canApproveInsp(u: User, i: any) {
  if (i.status !== 'submitted') return false; const l = i.levels?.[i.level_idx]; if (!l) return false;
  if (u.role === 'admin') return true;
  if (i.submitted_by === u.id || i.assigned_to === u.id) return false; // người kiểm tra không tự duyệt
  const a = l.approver; return a.type === 'user' ? a.value === u.id : can(u, 'inspection.approve') && (a.type === 'creator' ? i.created_by === u.id : a.value === u.role);
}
const same = (def: Definition, a: Answers, b: Answers) => { const n = (d: Answers) => stable(Object.fromEntries(Object.entries(d).filter(([, v]) => !isBlank(v)))); return n(mergeAnswers(def, a, {}, 'admin')) === n(mergeAnswers(def, b, {}, 'admin')); };

async function writeAnswers(q: Q, id: string, def: Definition, ev: FullEvaluation) {
  const f: string[] = [], r: string[] = [], c: string[] = [], n: (number | null)[] = [], v: string[] = [], t: (string | null)[] = [], num: (number | null)[] = [];
  const push = (fid: string, rid: string, cid: string, no: number | null, val: any) => { if (isBlank(val)) return; f.push(fid); r.push(rid); c.push(cid); n.push(no); v.push(J(val)); t.push(typeof val === 'object' ? null : String(val).slice(0, 500)); num.push(typeof val === 'number' ? val : typeof val === 'string' ? toNum(val) : null); };
  for (const x of indexForm(def.form).order) if (isGrid(x)) (ev.values[x.id] ?? []).forEach((row: any, k: number) => x.columns?.forEach(col => push(x.id, row._id, col.id, k + 1, row[col.id]))); else if (isInput(x)) push(x.id, '', '', null, ev.values[x.id]);
  await q.query('delete from inspection_answers where inspection_id=$1', [id]);
  if (f.length) await q.query('insert into inspection_answers(inspection_id,field_id,row_id,col_id,row_no,value,text_value,num_value) select $1,* from unnest($2::text[],$3::text[],$4::text[],$5::int[],$6::jsonb[],$7::text[],$8::numeric[])', [id, f, r, c, n, v, t, num]);
}
export type SyncResult = { status: 'ok' | 'conflict' | 'invalid' | 'missing_media'; [k: string]: any };

export async function saveInspection(q: Q, u: User, id: string, baseRev: number, data: Answers): Promise<SyncResult & { insp?: any; ev?: FullEvaluation; def?: Definition }> {
  const i = await loadInspection(q, u, id, true);
  if (!canEditInsp(u, i)) throw forbidden(EDITABLE.includes(i.status) ? 'Phiếu này không còn được giao cho bạn' : 'Phiếu đã nộp hoặc đã đóng, không sửa được nữa');
  const def = await versionDef(q, i.template_version_id); const merged = mergeAnswers(def, data, i.data, u.role); const unchanged = same(def, merged, i.data);
  if (Number(baseRev) !== i.rev && !unchanged) return { status: 'conflict', rev: i.rev, serverData: stripForRole(def, i.data, u.role), updatedAt: i.updated_at };
  const ev = evaluateForm(def, merged, i.context);
  if (unchanged && i.status !== 'assigned') return { status: 'ok', rev: i.rev, insp: i, ev, def };
  const n = await one(q, `update inspections set data=$2, rev=rev+1, status=case when status='assigned' then 'draft' else status end, result=$3, progress_done=$4, progress_total=$5, updated_at=now() where id=$1 returning *`, [id, J(merged), ev.result == null ? null : String(ev.result), ev.progress.done, ev.progress.total]);
  await writeAnswers(q, id, def, ev);
  return { status: 'ok', rev: n.rev, insp: n, ev, def };
}

export async function snapshot(q: Q, i: any, kind: 'submit' | 'approve', payload: any, u: User) {
  const p = JSON.parse(J(payload)); const seq = (await one(q, 'select coalesce(max(seq),0)+1 n from inspection_snapshots where inspection_id=$1', [i.id])).n;
  await q.query('insert into inspection_snapshots(inspection_id,kind,seq,payload,sha256,created_by) values($1,$2,$3,$4,$5,$6)', [i.id, kind, seq, J(p), sha(stable(p)), u.id]);
}
export const mediaIssue = async (q: Q, i: any, def: Definition, values: Answers) => {
  const ids = [...new Set(collectMedia(def, values).map(m => m.id))]; if (!ids.length) return { missing: [] as string[], files: [] as any[] };
  const files = (await rows(q, 'select id::text, sha256 from attachments where inspection_id=$1 and id::text=any($2)', [i.id, ids])); const ok = new Set(files.map(f => f.id));
  return { missing: ids.filter(x => !ok.has(x)), files };
};
export async function submitInspection(q: Q, u: User, id: string, baseRev: number, data: Answers): Promise<SyncResult> {
  const s = await saveInspection(q, u, id, baseRev, data); if (s.status !== 'ok') return s;
  const { insp, ev, def } = s as Required<typeof s>; const strip = { status: 'invalid' as const, rev: insp.rev };
  const errs = ev.issues.filter(x => x.level === 'error'); if (errs.length) return { ...strip, issues: ev.issues };
  const m = await mediaIssue(q, insp, def, ev.values); if (m.missing.length) return { status: 'missing_media', rev: insp.rev, missing: m.missing };
  const env = makeEnv(ev.values, insp.context); const wf = def.workflow;
  let levels: any[] = wf.levels.filter(l => testGroup(l.condition, env) === true); if (!levels.length) levels = [{ id: 'creator', name: 'Người giao phiếu duyệt', approver: { type: 'creator' } }];
  const n = await one(q, `update inspections set status='submitted', submitted_at=now(), submit_count=submit_count+1, level_idx=0, levels=$2, ncr_proposals=$3, return_reason=null, rev=rev+1, updated_at=now() where id=$1 returning *`, [id, J(levels), J(ev.ncr)]);
  await q.query("insert into approval_history(inspection_id,action,by_user,meta) values($1,'submit',$2,$3)", [id, u.id, J({ result: ev.result, seq: n.submit_count })]);
  await snapshot(q, n, 'submit', { templateVersionId: n.template_version_id, values: ev.values, context: n.context, result: ev.result, media: m.files, submittedAt: n.submitted_at, submittedBy: { id: u.id, name: u.name } }, u);
  if (wf.ncrMode === 'onSubmit') await createNcrs(q, u, n, ev.ncr);
  await audit(q, u, 'inspection.submit', 'inspection', id, { code: n.code, result: ev.result });
  await notifyLevel(q, n, `${u.name} nộp phiếu ${n.code}${ev.result ? ` – ${ev.result}` : ''}`, u.id);
  if (ev.alerts.length) await notify(q, [...await usersWith(q, ['lead']), n.created_by], `⚠ ${n.code}: ${ev.alerts.join('; ')}`, `/inspections/${id}`, u.id);
  return { status: 'ok', rev: n.rev, inspectionStatus: n.status, result: n.result, alerts: ev.alerts };
}
async function notifyLevel(q: Q, i: any, text: string, except: string) {
  const a = i.levels[i.level_idx].approver; const ids = a.type === 'user' ? [a.value] : a.type === 'creator' ? [i.created_by] : await usersWith(q, [a.value]);
  await notify(q, ids, text, `/inspections/${i.id}`, except);
}
export async function createNcrs(q: Q, u: User, i: any, props: any[]) {
  const out: any[] = [];
  for (const p of props) {
    const dup = await one(q, "select id from ncrs where inspection_id=$1 and rule_id=$2 and coalesce(row_id,'')=$3", [i.id, p.ruleId, p.row ?? '']); if (dup) continue;
    const n = await insertNcr(q, u, { inspectionId: i.id, poId: i.po_id, ruleId: p.ruleId, rowId: p.row, title: p.title, severity: p.severity, description: '' }); out.push(n);
  }
  return out;
}
export async function insertNcr(q: Q, u: User, n: any) {
  const c = `NCR-${new Date().getFullYear().toString().slice(2)}-${String((await one(q, "select nextval('ncr_seq') n")).n).padStart(4, '0')}`;
  const r = await one(q, 'insert into ncrs(code,inspection_id,po_id,rule_id,row_id,title,description,severity,due_date,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *', [c, n.inspectionId ?? null, n.poId, n.ruleId ?? null, n.rowId ?? null, String(n.title).slice(0, 300), n.description ?? '', n.severity, n.dueDate ?? null, u.id]);
  const fol = await rows(q, 'select user_id from po_followers where po_id=$1', [n.poId]);
  await notify(q, [...await usersWith(q, ['lead']), ...fol.map(f => f.user_id)], `${u.name} tạo ${c}: ${r.title}`, `/ncr/${r.id}`, u.id);
  await audit(q, u, 'ncr.create', 'ncr', r.id, { code: c, title: r.title }); return r;
}
export async function decide(q: Q, u: User, id: string, action: 'approve' | 'return', note: string | null, exception: boolean) {
  await loadInspection(q, u, id, true);
  const i = await one(q, "select i.*, (select by_user from approval_history h where h.inspection_id=i.id and action='submit' order by id desc limit 1) submitted_by from inspections i where id=$1", [id]);
  if (i.status !== 'submitted') throw conflict('Phiếu không ở trạng thái chờ duyệt');
  if (!canApproveInsp(u, i)) throw forbidden('Bạn không phải người duyệt của cấp hiện tại');
  const lv = i.levels[i.level_idx]; const def = await versionDef(q, i.template_version_id);
  const hist = (act: string, meta: any = {}) => q.query('insert into approval_history(inspection_id,action,level_idx,level_name,by_user,note,meta) values($1,$2,$3,$4,$5,$6,$7)', [id, act, i.level_idx, lv.name, u.id, note, J(meta)]);
  const people = [i.assigned_to, i.created_by, ...(await rows(q, 'select user_id from inspection_followers where inspection_id=$1', [id])).map(r => r.user_id)];
  if (action === 'return') {
    if (!note) throw bad('Nhập lý do trả lại');
    await q.query("update inspections set status='returned', return_reason=$2, rev=rev+1, updated_at=now() where id=$1", [id, note]); await hist('return');
    await audit(q, u, 'inspection.return', 'inspection', id, { code: i.code, note }); await notify(q, people, `${u.name} trả lại ${i.code}: ${note}`, `/inspections/${id}`, u.id); return { status: 'returned' };
  }
  const ev = evaluateForm(def, i.data, i.context); const env = makeEnv(ev.values, i.context);
  const open = await rows(q, "select code from ncrs where inspection_id=$1 and status<>'closed'", [id]); const reasons: string[] = [];
  if (def.workflow.requireExceptionIfOpenNcr && open.length) reasons.push(`Còn NCR chưa đóng: ${open.map(o => o.code).join(', ')}`);
  if (def.workflow.approveCondition?.items.length && testGroup(def.workflow.approveCondition, env) !== true) reasons.push('Phiếu chưa thỏa điều kiện duyệt của mẫu');
  if (reasons.length && !exception) throw new HttpError(409, reasons.join('. '), { code: 'need_exception', reasons });
  if (reasons.length && !note) throw bad('Duyệt ngoại lệ cần nhập lý do');
  await hist(reasons.length ? 'exception' : 'approve', reasons.length ? { reasons } : {});
  if (i.level_idx + 1 < i.levels.length) {
    const n = await one(q, 'update inspections set level_idx=level_idx+1, rev=rev+1, updated_at=now() where id=$1 returning *', [id]);
    await audit(q, u, 'inspection.approve_level', 'inspection', id, { code: i.code, level: lv.name }); await notifyLevel(q, n, `${i.code} chờ bạn duyệt: ${n.levels[n.level_idx].name}`, u.id); return { status: 'submitted', level: n.levels[n.level_idx].name };
  }
  if (def.workflow.ncrMode === 'onApprove') await createNcrs(q, u, i, ev.ncr);
  const n = await one(q, "update inspections set status='approved', approved_at=now(), rev=rev+1, updated_at=now() where id=$1 returning *", [id]);
  const m = await mediaIssue(q, i, def, ev.values);
  await snapshot(q, n, 'approve', { templateVersionId: n.template_version_id, values: ev.values, context: n.context, result: ev.result, media: m.files, submittedAt: n.submitted_at, approvedAt: n.approved_at, approvals: await approvals(q, id), ncrs: await ncrsOf(q, id), company: await company(q), reports: await reportsFor(q, n) }, u);
  await audit(q, u, 'inspection.approve', 'inspection', id, { code: i.code, exception: reasons });
  const extra: string[] = []; for (const a of def.workflow.onApproved) if (testGroup(a.condition, env) === true) extra.push(...await usersWith(q, a.roles));
  await notify(q, [...people, ...extra], `${u.name} duyệt ${reasons.length ? 'ngoại lệ ' : ''}phiếu ${i.code}`, `/inspections/${id}`, u.id); return { status: 'approved' };
}
export const approvals = async (q: Q, id: string) => (await rows(q, 'select h.*, u.name from approval_history h left join users u on u.id=h.by_user where inspection_id=$1 order by h.id', [id])).map(h => ({ level: h.level_name ?? '', name: h.name, action: h.action, at: h.at.toISOString(), note: h.note ?? '' }));
export const ncrsOf = (q: Q, id: string) => rows(q, 'select id,code,title,severity,status,description from ncrs where inspection_id=$1 order by created_at', [id]);
export const company = async (q: Q) => (await one(q, "select value from settings where key='company'"))?.value ?? {};
/** Với mỗi báo cáo: phiên bản đã phát hành mới nhất được thiết kế cho phiên bản template không mới hơn phiếu. */
export const reportsFor = async (q: Q, i: any) => rows(q, `select distinct on(r.id) r.id report_id, r.name, r.is_default, v.id version_id, v.version from report_templates r join report_versions v on v.report_id=r.id and v.status='published'
  where r.template_id=$1 and r.active order by r.id, (v.template_version<=(select version from template_versions where id=$2)) desc, case when v.template_version<=(select version from template_versions where id=$2) then v.version else -v.version end desc`, [i.template_id, i.template_version_id]);
export const photoFields = (def: Definition) => indexForm(def.form).order.filter(c => isPhoto(c) || c.columns?.some(isPhoto));
export const hasRestricted = (def: Definition) => indexForm(def.form).order.some(c => c.viewRoles?.length || c.columns?.some(x => x.viewRoles?.length));
export { isComputed };

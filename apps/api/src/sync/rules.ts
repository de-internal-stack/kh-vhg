/**
 * Server-side authorization + business validation for synced mutations.
 * Mirrors the prototype's can()/canEditTask()/canManageNCR()/myScope() — the
 * server is the final authority; client checks are only for UX.
 */
import type { AuthUser } from '../auth/session.js';
import type { Writable } from './collections.js';

export class RuleError extends Error {
  constructor(public code: 'forbidden' | 'invalid', message: string) {
    super(message);
  }
}
const deny = (m = 'Bạn không có quyền thực hiện thao tác này') => new RuleError('forbidden', m);
const invalid = (m: string) => new RuleError('invalid', m);

type P = Record<string, unknown>;
export interface MutationCtx {
  user: AuthUser;
  collection: Writable;
  op: 'upsert' | 'delete';
  before: P | null; // current server payload (null = new record)
  after: P | null; // merged payload that would be stored (null for delete)
  changed: string[]; // top-level fields that actually change
}

const INSP_STATUS = ['pending', 'draft', 'submitted', 'approved', 'rejected'];
/** Inspection state machine (from prototype: startInspection/saveDraft/submit/approve/reject). */
const INSP_FLOW: Record<string, string[]> = {
  pending: ['draft', 'submitted'],
  draft: ['submitted', 'pending'],
  rejected: ['draft', 'submitted'],
  submitted: ['approved', 'rejected'],
  approved: [],
};
const INSP_TYPES = ['WW', 'PLY', 'DIR', 'PIG', 'FIN', 'LCR', 'UVC', 'PHL'];
const NCR_STATUS = ['open', 'in-progress', 'closed'];
const SEVERITY = ['critical', 'major', 'minor'];

const isOps = (u: AuthUser) => u.role === 'admin' || u.role === 'lead';
const onlyFields = (changed: string[], allowed: string[]) => changed.every((f) => allowed.includes(f));

/** JSON with sorted object keys: jsonb (server) and the client store keys in different orders (pentest O-5). */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v as P).sort().map((k) => JSON.stringify(k) + ':' + canonical((v as P)[k])).join(',') + '}';
  return JSON.stringify(v) ?? 'null';
}

/**
 * Follower list edits by non-ops users (prototype: toggleFollow / addFollower).
 * Pentest PT-07: a non-ops user may only add or remove THEMSELVES — granting another person read
 * access to a record (adding them as follower) is Lead/Admin only.
 * (Visibility of the record itself is enforced in push.ts before rules run.)
 */
function assertFollowersChange(user: AuthUser, before: P | null, after: P) {
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const b = list(before?.followers), a = list(after.followers);
  if (!a.every((x) => typeof x === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(x))) throw invalid('Danh sách người theo dõi không hợp lệ');
  if (a.length > 200) throw invalid('Quá nhiều người theo dõi');
  const removed = b.filter((x) => !a.includes(x));
  if (removed.some((x) => x !== user.id)) throw deny('Chỉ Lead/Admin được bỏ người khác khỏi danh sách theo dõi');
  const added = a.filter((x) => !b.includes(x));
  if (added.some((x) => x !== user.id)) throw deny('Chỉ Lead/Admin được thêm người khác vào danh sách theo dõi');
}

function historyAppendOnly(before: P | null, after: P | null) {
  const b = Array.isArray(before?.history) ? (before!.history as unknown[]) : [];
  const a = Array.isArray(after?.history) ? (after!.history as unknown[]) : [];
  if (a.length < b.length) return false;
  return b.every((e, i) => canonical(e) === canonical(a[i]));
}

/**
 * Client-supplied timestamps (offline-first: a form may be filled and submitted offline, then synced
 * later) must lie between "now - max offline period" and "now + small clock skew" (pentest PT-05).
 * OFFLINE_SESSION_DAYS defaults to 7: a device cannot work offline longer than that.
 */
export const CLIENT_TIME_MAX_AGE_MS = 8 * 86400_000;
const CLIENT_TIME_SKEW_MS = 10 * 60_000;
function assertClientTime(v: unknown, field: string, now = Date.now()) {
  if (v === null || v === undefined || v === '') return;
  const t = new Date(String(v)).getTime();
  if (!Number.isFinite(t) || t < now - CLIENT_TIME_MAX_AGE_MS || t > now + CLIENT_TIME_SKEW_MS) throw invalid(`Thời điểm không hợp lệ: ${field}`);
}

/**
 * Workflow history entries (pentest PT-01 / PT-06). Entries are rendered in other users' browsers and
 * are part of the audit trail, so every NEW entry must: be written by the caller, use a known action that
 * matches what this mutation actually does, carry only known short string fields, and have a plausible time.
 */
const HIST_ACTIONS = ['assign', 'reassign', 'submit', 'approve', 'reject'] as const;
const HIST_KEYS = new Set(['at', 'by', 'action', 'to', 'from', 'reason']);
function assertHistoryAdditions(user: AuthUser, before: P | null, after: P) {
  const b = Array.isArray(before?.history) ? (before!.history as unknown[]).length : 0;
  const a = Array.isArray(after.history) ? (after.history as unknown[]) : [];
  if (after.history !== undefined && !Array.isArray(after.history)) throw invalid('Lịch sử phiếu không hợp lệ');
  if (a.length - b > 20) throw invalid('Quá nhiều mục lịch sử');
  const from = before ? String(before.status) : null, to = String(after.status);
  for (const e of a.slice(b) as P[]) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw invalid('Mục lịch sử không hợp lệ');
    for (const [k, v] of Object.entries(e)) {
      if (!HIST_KEYS.has(k)) throw invalid(`Mục lịch sử có trường không hợp lệ: ${k.slice(0, 40)}`);
      if (v !== null && (typeof v !== 'string' || v.length > 500)) throw invalid('Mục lịch sử không hợp lệ');
    }
    if (e.by !== user.id) throw deny('Mục lịch sử phải đứng tên chính người thực hiện');
    const act = e.action as (typeof HIST_ACTIONS)[number];
    if (!HIST_ACTIONS.includes(act)) throw invalid('Hành động lịch sử không hợp lệ');
    if ((act === 'assign' || act === 'reassign') && !isOps(user)) throw deny('Chỉ Lead/Admin được giao phiếu');
    if (act === 'approve' && !(isOps(user) && to === 'approved' && from !== 'approved')) throw invalid('Mục "duyệt" không khớp trạng thái phiếu');
    if (act === 'reject' && !(isOps(user) && to === 'rejected' && from !== 'rejected')) throw invalid('Mục "trả lại" không khớp trạng thái phiếu');
    if (act === 'submit' && !(to === 'submitted' && from !== 'submitted')) throw invalid('Mục "nộp phiếu" không khớp trạng thái phiếu');
    for (const k of ['to', 'from'] as const) if (e[k] != null && !/^[A-Za-z0-9._-]{1,80}$/.test(String(e[k]))) throw invalid('Mục lịch sử không hợp lệ');
    assertClientTime(e.at, 'history.at');
  }
}

/**
 * Check results are rendered into class="" attributes by the UI (pentest PT-01): every `result` value
 * anywhere inside the checklist / form document must be one of the values the UI itself produces.
 */
const RESULT_VALUES = new Set(['pass', 'fail', 'na', 'pending', '']);
export function assertResultValues(v: unknown, depth = 0): void {
  if (depth > 12 || v === null || typeof v !== 'object') return;
  if (Array.isArray(v)) return v.forEach((x) => assertResultValues(x, depth + 1));
  for (const [k, x] of Object.entries(v as P)) {
    if (k === 'result' && x !== null && x !== undefined && !(typeof x === 'string' && RESULT_VALUES.has(x))) throw invalid('Kết quả kiểm tra không hợp lệ');
    assertResultValues(x, depth + 1);
  }
}
const RESULT_FIELDS = ['checklistItems', 'doc', 'stages'];

function checkInspection(ctx: MutationCtx) {
  const { user, before, after, changed, op } = ctx;
  if (op === 'delete') {
    if (!isOps(user)) throw deny();
    return;
  }
  const a = after!;
  if (!INSP_TYPES.includes(String(a.type))) throw invalid('Loại kiểm tra không hợp lệ');
  if (!INSP_STATUS.includes(String(a.status))) throw invalid('Trạng thái phiếu không hợp lệ');
  if (!a.poId) throw invalid('Phiếu phải gắn với PO');

  if (RESULT_FIELDS.some((f) => !before || changed.includes(f))) for (const f of RESULT_FIELDS) assertResultValues(a[f]);

  if (!before) {
    // Create + assign: Lead/Admin only (prototype: can('assign')).
    if (!isOps(user)) throw deny('Chỉ Lead/Admin được tạo & giao phiếu');
    if (a.createdBy && a.createdBy !== user.id && user.role !== 'admin') throw deny('Không được tạo phiếu thay người khác');
    if (a.history !== undefined) assertHistoryAdditions(user, null, a);
    return;
  }

  const from = String(before.status), to = String(a.status);
  if (from !== to) {
    const allowed = INSP_FLOW[from] ?? [];
    if (!allowed.includes(to) && user.role !== 'admin') throw invalid(`Không thể chuyển phiếu từ "${from}" sang "${to}"`);
    if ((to === 'approved' || to === 'rejected') && !isOps(user)) throw deny('Chỉ Lead/Admin được duyệt hoặc trả lại phiếu');
    if (to === 'rejected' && !String(a.rejectReason ?? '').trim()) throw invalid('Trả lại phiếu cần có lý do');
    // PT-09: the person who performed the inspection cannot approve it (Admin may, as a logged override).
    if (to === 'approved' && user.role === 'lead' && before.assignedTo === user.id) throw deny('Không được tự duyệt phiếu do chính mình kiểm tra');
  }
  // PT-06: history is append-only for everyone (incl. Admin) and new entries are validated.
  if (!historyAppendOnly(before, a)) throw invalid('Lịch sử phiếu chỉ được bổ sung, không được sửa');
  if (changed.includes('history')) assertHistoryAdditions(user, before, a);
  // PT-05: an approved inspection is locked; only following/unfollowing remains (Admin: logged override).
  if (from === 'approved' && user.role !== 'admin' && !onlyFields(changed, ['followers'])) throw deny('Phiếu đã duyệt — không thể sửa');
  // PT-05: approval time is stamped by the server on approval (push.ts); nobody back-dates it afterwards.
  if (changed.includes('approvedAt') && !(to === 'approved' && from !== 'approved') && user.role !== 'admin') throw deny('Không được sửa thời điểm duyệt');
  if (changed.includes('submittedAt')) assertClientTime(a.submittedAt, 'submittedAt');
  if (isOps(user)) return;
  if (changed.includes('followers')) assertFollowersChange(user, before, a);

  if (user.role === 'qc' && before.assignedTo === user.id) {
    const locked = ['assignedTo', 'createdBy', 'type', 'poId', 'pos', 'dueDate', 'approvedAt', 'rejectReason', 'createdAt'];
    const bad = changed.filter((f) => locked.includes(f));
    if (bad.length) throw deny(`QC không được sửa: ${bad.join(', ')}`);
    if (from === 'submitted' || from === 'approved') {
      // Submitted/approved forms are frozen for QC (only following / adding self-notes is allowed).
      if (!onlyFields(changed, ['followers'])) throw deny('Phiếu đã nộp — không thể sửa');
    }
    return;
  }
  // Followers / other viewers: may only change the follower list.
  if (!onlyFields(changed, ['followers'])) throw deny();
}

function checkNcr(ctx: MutationCtx) {
  const { user, before, after, changed, op } = ctx;
  if (op === 'delete') {
    if (!isOps(user)) throw deny();
    return;
  }
  const a = after!;
  if (!NCR_STATUS.includes(String(a.status ?? 'open'))) throw invalid('Trạng thái NCR không hợp lệ');
  if (a.severity != null && !SEVERITY.includes(String(a.severity))) throw invalid('Mức độ NCR không hợp lệ');
  if (isOps(user)) return;
  if (changed.includes('followers')) assertFollowersChange(user, before, a);
  if (!before) {
    if (user.role !== 'qc') throw deny();
    if (a.createdBy !== user.id) throw deny('NCR phải do chính bạn tạo');
    if ((a.status ?? 'open') !== 'open') throw invalid('NCR mới phải ở trạng thái mở');
    // PT-08: inspId/poId must point into the QC's own scope — checked against the database in push.ts.
    if (typeof a.inspId !== 'string' || !a.inspId) throw invalid('NCR phải gắn với phiếu kiểm tra');
    return;
  }
  // PT-03: a closed NCR is final for non-ops users (only following/unfollowing).
  if (before.status === 'closed') {
    if (!onlyFields(changed, ['followers'])) throw deny('NCR đã đóng — không thể sửa');
    return;
  }
  if (user.role === 'qc' && before.createdBy === user.id) {
    // PT-08: the NCR stays attached to the inspection/PO it was raised on.
    const locked = ['createdBy', 'status', 'disposition', 'capaId', 'closedAt', 'inspId', 'poId'];
    if (changed.some((f) => locked.includes(f))) throw deny('Chỉ Lead/Admin được xử lý NCR');
    return;
  }
  const allowed = user.role === 'qc' ? ['photos', 'followers'] : ['followers'];
  if (!onlyFields(changed, allowed)) throw deny();
  // PT-03: someone else's NCR — photos may be added, never removed (evidence).
  if (changed.includes('photos')) {
    const had = (Array.isArray(before.photos) ? before.photos : []).map(canonical);
    const now = new Set((Array.isArray(a.photos) ? a.photos : []).map(canonical));
    if (had.some((p) => !now.has(p))) throw deny('Không được xoá ảnh bằng chứng của NCR do người khác tạo');
  }
}

function checkLoad(ctx: MutationCtx) {
  const { user, before, changed, op } = ctx;
  if (ctx.after && (!before || changed.includes('checklistItems'))) assertResultValues(ctx.after.checklistItems);
  if (isOps(user)) return;
  if (op === 'delete' || !before) throw deny();
  if (user.role === 'qc' && before.assignedTo === user.id) {
    // QC edits only while loading / returned; submitting hands it to Lead (locked until approved or returned).
    if (!['open', 'rejected', undefined, null].includes(before.status as string | undefined | null)) throw deny('Lệnh đóng đã nộp/duyệt — không sửa được');
    if (!onlyFields(changed, ['checklistItems', 'status', 'completedAt', 'submittedAt', 'photos', 'containerNo', 'date'])) throw deny();
    if (changed.includes('status') && !['open', 'submitted'].includes(ctx.after?.status as string)) throw deny('QC chỉ được nộp lệnh đóng');
    return;
  }
  throw deny();
}

function checkNotification(ctx: MutationCtx) {
  const { user, before, after, changed, op } = ctx;
  if (op === 'delete') throw deny();
  if (!before) {
    if (after!.by !== user.id) throw deny('Thông báo phải do chính bạn tạo');
    if (after!.read === true) throw invalid('Thông báo mới phải chưa đọc');
    return;
  }
  if (before.to !== user.id) throw deny();
  if (!onlyFields(changed, ['read'])) throw deny();
}

/**
 * Mass-assignment guard (VULN-20): the top-level fields a QC / Merchandiser may ever write, per
 * collection — every field the prototype UI produces (legacy/app.js) plus record identity. Role rules
 * above narrow this further (locked fields, followers-only, …). Lead/Admin are not restricted here.
 * A new field written by the UI must be added here (and covered by a test).
 */
export const NON_OPS_FIELDS: Partial<Record<Writable, ReadonlySet<string>>> = {
  inspections: new Set(['id', 'type', 'poId', 'pos', 'assignedTo', 'createdBy', 'createdAt', 'dueDate', 'status', 'submittedAt', 'approvedAt',
    'rejectReason', 'checklistItems', 'photos', 'history', 'doc', 'stages', 'note', 'codes', 'followers']),
  ncrs: new Set(['id', 'inspId', 'poId', 'checkpointLabel', 'severity', 'desc', 'photos', 'status', 'createdBy', 'createdAt', 'followers',
    'closedAt', 'disposition', 'capaId']),
  loads: new Set(['id', 'poId', 'assignedTo', 'createdBy', 'createdAt', 'date', 'status', 'checklistItems', 'completedAt', 'submittedAt', 'containerNo', 'photos', 'note', 'rejectReason', 'approvedAt', 'approvedBy']),
  notifications: new Set(['id', 'to', 'by', 'text', 'ref', 'at', 'read']),
};

function assertKnownFields(ctx: MutationCtx) {
  if (isOps(ctx.user) || !ctx.after) return;
  const allowed = NON_OPS_FIELDS[ctx.collection];
  if (!allowed) return; // capas / shipExceptions: non-ops cannot write at all
  // New records: every key. Updates: keys that change (unchanged legacy keys are tolerated).
  const keys = ctx.before ? ctx.changed : Object.keys(ctx.after);
  const unknown = keys.filter((k) => !allowed.has(k));
  if (unknown.length) throw invalid(`Trường không được phép: ${unknown.slice(0, 5).join(', ')}`);
}

export function authorizeMutation(ctx: MutationCtx) {
  assertKnownFields(ctx);
  switch (ctx.collection) {
    case 'inspections': return checkInspection(ctx);
    case 'ncrs': return checkNcr(ctx);
    case 'capas':
    case 'shipExceptions':
      if (!isOps(ctx.user)) throw deny();
      return;
    case 'loads': return checkLoad(ctx);
    case 'notifications': return checkNotification(ctx);
  }
}

const SAFE_FILE_URL = /^\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(full|thumb)$/;
/**
 * Every `url` property inside a synced record is a photo reference and must be exactly
 * /files/<uuid>/(full|thumb) — blocks javascript:/quote-breakout payloads at the source (VULN-02).
 */
export function assertSafeUrls(payload: unknown) {
  const walk = (v: unknown, depth: number): void => {
    if (depth > 12 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === 'url' && x !== null && x !== '' && !(typeof x === 'string' && SAFE_FILE_URL.test(x))) throw invalid('Đường dẫn ảnh không hợp lệ');
      walk(x, depth + 1);
    }
  };
  walk(payload, 0);
}

/** Reject inline binary data: images must go through the attachment pipeline. */
export function assertNoInlineBinary(payload: unknown) {
  const s = JSON.stringify(payload);
  if (s.length > 2_000_000) throw invalid('Bản ghi quá lớn (tối đa 2 MB)');
  if (/"data:[a-z]+\/[a-z0-9.+-]+;base64,/i.test(s)) throw invalid('Ảnh phải được tải lên qua hệ thống đính kèm, không nhúng base64');
}

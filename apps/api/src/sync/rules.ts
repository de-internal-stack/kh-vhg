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

/**
 * Follower list edits by non-ops users (prototype: toggleFollow / addFollower).
 * Anyone who can see the record may follow it or add other people; only Lead/Admin may remove
 * someone else. (Visibility of the record itself is enforced in push.ts before rules run.)
 */
function assertFollowersChange(user: AuthUser, before: P | null, after: P) {
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const b = list(before?.followers), a = list(after.followers);
  if (!a.every((x) => typeof x === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(x))) throw invalid('Danh sách người theo dõi không hợp lệ');
  if (a.length > 200) throw invalid('Quá nhiều người theo dõi');
  const removed = b.filter((x) => !a.includes(x));
  if (removed.some((x) => x !== user.id)) throw deny('Chỉ Lead/Admin được bỏ người khác khỏi danh sách theo dõi');
}

function historyAppendOnly(before: P | null, after: P | null) {
  const b = Array.isArray(before?.history) ? (before!.history as unknown[]) : [];
  const a = Array.isArray(after?.history) ? (after!.history as unknown[]) : [];
  if (a.length < b.length) return false;
  return b.every((e, i) => JSON.stringify(e) === JSON.stringify(a[i]));
}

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

  if (!before) {
    // Create + assign: Lead/Admin only (prototype: can('assign')).
    if (!isOps(user)) throw deny('Chỉ Lead/Admin được tạo & giao phiếu');
    if (a.createdBy && a.createdBy !== user.id && user.role !== 'admin') throw deny('Không được tạo phiếu thay người khác');
    return;
  }

  const from = String(before.status), to = String(a.status);
  if (from !== to) {
    const allowed = INSP_FLOW[from] ?? [];
    if (!allowed.includes(to) && user.role !== 'admin') throw invalid(`Không thể chuyển phiếu từ "${from}" sang "${to}"`);
    if ((to === 'approved' || to === 'rejected') && !isOps(user)) throw deny('Chỉ Lead/Admin được duyệt hoặc trả lại phiếu');
    if (to === 'rejected' && !String(a.rejectReason ?? '').trim()) throw invalid('Trả lại phiếu cần có lý do');
  }
  if (!historyAppendOnly(before, a) && user.role !== 'admin') throw invalid('Lịch sử phiếu chỉ được bổ sung, không được sửa');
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
    return;
  }
  if (user.role === 'qc' && before.createdBy === user.id && before.status !== 'closed') {
    const locked = ['createdBy', 'status', 'disposition', 'capaId', 'closedAt'];
    if (changed.some((f) => locked.includes(f))) throw deny('Chỉ Lead/Admin được xử lý NCR');
    return;
  }
  const allowed = user.role === 'qc' ? ['photos', 'followers'] : ['followers'];
  if (!onlyFields(changed, allowed)) throw deny();
}

function checkLoad(ctx: MutationCtx) {
  const { user, before, changed, op } = ctx;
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

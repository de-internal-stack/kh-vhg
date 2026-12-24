import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { one, pool, rows, J, type Q } from './db.ts';
import type { Role } from '@vhg/shared';
const scrypt = promisify(scryptCb) as (p: string, s: Buffer, n: number) => Promise<Buffer>;

export class HttpError extends Error { status: number; extra: any; constructor(status: number, message: string, extra: any = {}) { super(message); this.status = status; this.extra = extra; } }
export const bad = (m: string, extra?: any) => new HttpError(400, m, extra), notFound = (m = 'Không tìm thấy') => new HttpError(404, m), forbidden = (m = 'Bạn không có quyền thực hiện thao tác này') => new HttpError(403, m), conflict = (m: string, extra?: any) => new HttpError(409, m, extra);

export interface User { id: string; username: string; name: string; role: Role; color: string; org: string | null; perms: Set<string>; factories: number[]; mustChange: boolean }
export const can = (u: User, p: string) => u.perms.has(p);
export const need = (u: User, ...p: string[]) => { if (!p.some(x => u.perms.has(x))) throw forbidden(); };

export const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export async function hashPassword(p: string) { const s = randomBytes(16); return `${s.toString('hex')}:${(await scrypt(p.normalize(), s, 64)).toString('hex')}`; }
export async function checkPassword(p: string, h: string) { const [s, k] = h.split(':'); const a = await scrypt(p.normalize(), Buffer.from(s, 'hex'), 64); return timingSafeEqual(a, Buffer.from(k, 'hex')); }
export const validPassword = (p: any) => { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw bad('Mật khẩu cần ít nhất 8 ký tự'); return p; };

export const SESSION_DAYS = 14, COOKIE = 'vhg_sid';
export async function loadUser(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const u = await one(pool, `select u.*, array(select permission_id from role_permissions where role_id=u.role_id) rp, coalesce((select jsonb_object_agg(permission_id,granted) from user_permissions where user_id=u.id),'{}') up
    from sessions s join users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now() and u.active`, [sha(token)]);
  if (!u) return null;
  const perms = new Set<string>(u.rp); for (const [k, g] of Object.entries(u.up)) if (g) perms.add(k); else perms.delete(k);
  return { id: u.id, username: u.username, name: u.name, role: u.role_id, color: u.color, org: u.org, perms, factories: u.scope_factories, mustChange: u.must_change_password };
}
export type Ctx = { user: User; body: any; params: any; query: any; req: FastifyRequest; reply: FastifyReply };
export function router(app: FastifyInstance) {
  return (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, perm: string | string[] | null, h: (c: Ctx) => Promise<any>, opts: any = {}) =>
    app.route({ method, url: `/api${url}`, ...opts, handler: async (req, reply) => {
      const user = await loadUser(req.cookies[COOKIE]); if (!user) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn');
      if (user.mustChange && !['/me', '/me/password'].includes(url)) throw new HttpError(403, 'Cần đổi mật khẩu trước khi tiếp tục', { code: 'must_change_password' });
      if (perm) need(user, ...(Array.isArray(perm) ? perm : [perm]));
      const r = await h({ user, body: req.body ?? {}, params: req.params, query: req.query, req, reply }); return r ?? { ok: true };
    } });
}
// ── Kiểm tra đầu vào ──
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = (v: any, n = 'id') => { if (typeof v !== 'string' || !UUID.test(v)) throw bad(`${n} không hợp lệ`); return v; };
export const str = (v: any, n: string, max = 300) => { const s = typeof v === 'string' ? v.trim() : ''; if (!s) throw bad(`Chưa nhập ${n}`); if (s.length > max) throw bad(`${n} dài quá ${max} ký tự`); return s; };
export const opt = (v: any, max = 2000) => { if (v == null || v === '') return null; if (typeof v !== 'string') throw bad('Dữ liệu không hợp lệ'); return v.trim().slice(0, max) || null; };
export const int = (v: any, n = 'số') => { const x = Number(v); if (!Number.isInteger(x) || Math.abs(x) > 2147483647) throw bad(`${n} không hợp lệ`); return x; };
export const date = (v: any, n: string) => { if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) throw bad(`${n} không hợp lệ`); return v; };
export const oneOf = <T extends string>(v: any, l: readonly T[], n: string): T => { if (!l.includes(v)) throw bad(`${n} không hợp lệ`); return v; };

export const audit = (q: Q, u: User | null, action: string, entity: string, id: any, detail: any = {}, ip?: string) => q.query('insert into audit_logs(user_id,action,entity,entity_id,detail,ip) values($1,$2,$3,$4,$5,$6)', [u?.id ?? null, action, entity, id == null ? null : String(id), J(detail), ip ?? null]);
export async function notify(q: Q, ids: (string | null | undefined)[], text: string, link: string, except?: string) {
  const l = [...new Set(ids.filter((x): x is string => !!x && x !== except))]; if (l.length) await q.query('insert into notifications(user_id,text,link) select unnest($1::uuid[]),$2,$3', [l, text.slice(0, 500), link]);
}
export const usersWith = async (q: Q, roles: string[]) => (await rows(q, 'select id from users where active and role_id=any($1)', [roles])).map(r => r.id);
/** JSON với khóa đã sắp xếp: jsonb không giữ thứ tự khóa nên mã băm phải dựa trên dạng này. */
export const stable = (v: any): string => (Array.isArray(v) ? `[${v.map(x => stable(x ?? null)).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}` : JSON.stringify(v ?? null));

// ── Phạm vi dữ liệu: điều kiện SQL dùng cho mọi truy vấn PO/phiếu ──
export function scope(u: User, params: any[]) {
  const p = (v: any) => `$${params.push(v)}`;
  if (can(u, 'inspection.viewAll')) {
    if (!u.factories.length) return { insp: 'true', po: 'true' };
    const f = p(u.factories); return { insp: `exists(select 1 from inspection_pos ip join purchase_orders sp on sp.id=ip.po_id where ip.inspection_id=i.id and sp.factory_id=any(${f}))`, po: `po.factory_id=any(${f})` };
  }
  const me = p(u.id); const pf = `exists(select 1 from inspection_pos ip join po_followers f on f.po_id=ip.po_id where ip.inspection_id=i.id and f.user_id=${me})`;
  const insp = `(i.assigned_to=${me} or exists(select 1 from inspection_followers f where f.inspection_id=i.id and f.user_id=${me}) or ${pf})`;
  return { insp, po: `(exists(select 1 from po_followers f where f.po_id=po.id and f.user_id=${me}) or exists(select 1 from inspection_pos xp join inspections i on i.id=xp.inspection_id where xp.po_id=po.id and i.status<>'cancelled' and ${insp}))` };
}

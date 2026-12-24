import type { FastifyInstance } from 'fastify';
import { randomBytes } from 'node:crypto';
import { one, pool, rows, tx, J } from '../db.ts';
import { audit, bad, checkPassword, COOKIE, forbidden, hashPassword, HttpError, loadUser, notFound, oneOf, opt, router, SESSION_DAYS, sha, str, uuid, validPassword, type User } from '../lib.ts';
const pub = (u: User) => ({ id: u.id, username: u.username, name: u.name, role: u.role, color: u.color, org: u.org, perms: [...u.perms], mustChange: u.mustChange });
const hits = new Map<string, { n: number; t: number }>();
const DUMMY = await hashPassword(randomBytes(12).toString('hex'));
const COLORS = ['#0d9488', '#2563eb', '#7c3aed', '#db2777', '#059669', '#d97706', '#0891b2', '#be123c'];
export default (app: FastifyInstance) => {
  const cookieOpt = { httpOnly: true, sameSite: 'strict' as const, path: '/', secure: process.env.COOKIE_SECURE === '1' };
  app.post('/api/login', async (req, reply) => {
    const k = req.ip, now = Date.now(), h = hits.get(k); const lim = Number(process.env.LOGIN_LIMIT ?? 30); if (hits.size > 5000) hits.clear();
    if (h && now - h.t < 600e3) { if (++h.n > lim) throw new HttpError(429, 'Đăng nhập quá nhiều lần, thử lại sau 10 phút'); } else hits.set(k, { n: 1, t: now });
    const b: any = req.body ?? {}; const u = await one(pool, 'select * from users where username=$1', [String(b.username ?? '').trim().toLowerCase()]);
    if (u?.locked_until && u.locked_until > new Date()) throw new HttpError(429, 'Tài khoản tạm khóa do nhập sai nhiều lần, thử lại sau 15 phút');
    const ok = await checkPassword(String(b.password ?? ''), u?.password_hash ?? DUMMY);
    if (!u || !ok || !u.active) {
      if (u) await pool.query("update users set failed_logins=case when failed_logins>=7 then 0 else failed_logins+1 end, locked_until=case when failed_logins>=7 then now()+interval '15 minutes' end where id=$1", [u.id]);
      throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu');
    }
    const token = randomBytes(32).toString('base64url');
    await tx(async q => { await q.query('update users set failed_logins=0, locked_until=null where id=$1', [u.id]); await q.query('delete from sessions where expires_at<now()'); await q.query('insert into sessions(token_hash,user_id,expires_at,user_agent) values($1,$2,now()+make_interval(days=>$3),$4)', [sha(token), u.id, SESSION_DAYS, String(req.headers['user-agent'] ?? '').slice(0, 200)]); await audit(q, { id: u.id } as User, 'login', 'user', u.id, {}, req.ip); });
    reply.setCookie(COOKIE, token, { ...cookieOpt, maxAge: SESSION_DAYS * 86400 }); return pub((await loadUser(token))!);
  });
  app.post('/api/logout', async (req, reply) => { const t = req.cookies[COOKIE]; if (t) await pool.query('delete from sessions where token_hash=$1', [sha(t)]); reply.clearCookie(COOKIE, cookieOpt); return { ok: true }; });
  const r = router(app);
  r('GET', '/me', null, async ({ user }) => ({ ...pub(user), unread: (await one(pool, 'select count(*)::int n from notifications where user_id=$1 and not read', [user.id])).n }));
  r('POST', '/me/password', null, async ({ user, body, req }) => {
    const u = await one(pool, 'select password_hash from users where id=$1', [user.id]); if (!await checkPassword(String(body.current ?? ''), u.password_hash)) throw bad('Mật khẩu hiện tại không đúng');
    if (body.next === body.current) throw bad('Mật khẩu mới phải khác mật khẩu cũ');
    await pool.query('update users set password_hash=$2, must_change_password=false where id=$1', [user.id, await hashPassword(validPassword(body.next))]); await pool.query('delete from sessions where user_id=$1 and token_hash<>$2', [user.id, sha(req.cookies[COOKIE]!)]); await audit(pool, user, 'user.password', 'user', user.id);
  });
  r('GET', '/people', null, async () => rows(pool, 'select id,name,role_id role,color,org from users where active order by name'));
  r('GET', '/users', 'admin.users', async () => ({
    users: await rows(pool, "select u.id,username,name,role_id role,org,color,active,scope_factories,must_change_password,created_at, coalesce((select jsonb_object_agg(permission_id,granted) from user_permissions where user_id=u.id),'{}') overrides from users u order by active desc, role_id, name"),
    roles: await rows(pool, 'select r.id,r.name,array(select permission_id from role_permissions where role_id=r.id) perms from roles r'), permissions: await rows(pool, 'select * from permissions order by grp,label'),
  }));
  /** Chống leo quyền: người không phải Admin không được động vào tài khoản Admin, tạo Admin hay cấp quyền mình không có. */
  const guard = async (q: any, user: User, role: string, b: any, target?: any) => {
    if (user.role === 'admin') return; if (role === 'admin' || target?.role_id === 'admin') throw forbidden('Chỉ Admin được quản lý tài khoản Admin');
    const eff = async (r: string, ov: Record<string, any>) => { const p = new Set<string>((await rows(q, 'select permission_id p from role_permissions where role_id=$1', [r])).map(x => x.p)); for (const [k, g] of Object.entries(ov)) if (g === true) p.add(k); else if (g === false) p.delete(k); return p; };
    const old = target ? Object.fromEntries((await rows(q, 'select permission_id p, granted from user_permissions where user_id=$1', [target.id])).map(x => [x.p, x.granted])) : {};
    const before = target ? await eff(target.role_id, old) : new Set<string>(), after = await eff(role, b.overrides ?? old);
    if ([...before, ...after].some(p => !user.perms.has(p))) throw forbidden('Không thể cấp hoặc quản lý quyền cao hơn quyền của bạn');
    if (target?.id === user.id && Array.isArray(b.scope_factories) && JSON.stringify([...b.scope_factories].sort()) !== JSON.stringify([...target.scope_factories].sort())) throw forbidden('Không thể tự đổi phạm vi nhà máy của mình');
  };
  const saveExtras = async (q: any, id: string, b: any) => {
    if (b.overrides) { await q.query('delete from user_permissions where user_id=$1', [id]); for (const [p, g] of Object.entries(b.overrides)) if (typeof g === 'boolean') await q.query('insert into user_permissions values($1,$2,$3)', [id, p, g]); }
    if (Array.isArray(b.scope_factories)) await q.query('update users set scope_factories=$2 where id=$1', [id, b.scope_factories.map(Number).filter(Number.isInteger)]);
  };
  r('POST', '/users', 'admin.users', async ({ user, body }) => tx(async q => {
    const username = str(body.username, 'tên đăng nhập', 60).toLowerCase(); if (!/^[a-z0-9._@-]{3,60}$/.test(username)) throw bad('Tên đăng nhập chỉ gồm chữ thường, số và . _ @ -'); await guard(q, user, body.role, body);
    const u = await one(q, 'insert into users(username,name,role_id,org,color,password_hash,must_change_password) values($1,$2,$3,$4,$5,$6,true) returning id', [username, str(body.name, 'họ tên', 120), oneOf(body.role, ['admin', 'lead', 'qc', 'mer'], 'Vai trò'), opt(body.org, 120), COLORS[username.length % COLORS.length], await hashPassword(validPassword(body.password))]);
    await saveExtras(q, u.id, body); await audit(q, user, 'user.create', 'user', u.id, { username, role: body.role }); return u;
  }));
  r('PATCH', '/users/:id', 'admin.users', async ({ user, body, params }) => tx(async q => {
    const id = uuid(params.id); const u = await one(q, 'select * from users where id=$1 for update', [id]); if (!u) throw notFound();
    const role = body.role == null ? u.role_id : oneOf(body.role, ['admin', 'lead', 'qc', 'mer'], 'Vai trò'), active = body.active == null ? u.active : !!body.active;
    await guard(q, user, role, body, u);
    if (id === user.id && (!active || role !== u.role_id)) throw bad('Không thể tự khóa hoặc đổi vai trò của chính mình');
    if (id === user.id && body.overrides?.['admin.users'] === false) throw bad('Không thể tự bỏ quyền quản lý tài khoản của mình');
    await q.query('update users set name=$2, role_id=$3, active=$4, org=$5 where id=$1', [id, body.name == null ? u.name : str(body.name, 'họ tên', 120), role, active, body.org === undefined ? u.org : opt(body.org, 120)]);
    if (body.password) await q.query('update users set password_hash=$2, must_change_password=true, failed_logins=0, locked_until=null where id=$1', [id, await hashPassword(validPassword(body.password))]);
    if (!active || body.password) await q.query('delete from sessions where user_id=$1', [id]);
    await saveExtras(q, id, body); await audit(q, user, 'user.update', 'user', id, { username: u.username, role, active, overrides: body.overrides, passwordReset: !!body.password });
  }));
  r('GET', '/settings', null, async () => Object.fromEntries((await rows(pool, 'select * from settings')).map(s => [s.key, s.value])));
  r('PUT', '/settings', 'admin.settings', async ({ user, body }) => tx(async q => {
    if (body.company) { const c = body.company; const logo = c.logo || undefined; if (logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 1_500_000)) throw bad('Logo phải là ảnh PNG/JPG dưới 1 MB'); await q.query("insert into settings values('company',$1) on conflict(key) do update set value=excluded.value", [J({ name: str(c.name, 'tên công ty'), nameEn: opt(c.nameEn, 300) ?? '', address: opt(c.address, 300) ?? '', logo })]); }
    if (body.policy) await q.query("insert into settings values('policy',$1) on conflict(key) do update set value=excluded.value", [J({ selfApproveTemplate: !!body.policy.selfApproveTemplate })]);
    await audit(q, user, 'settings.update', 'settings', null, { keys: Object.keys(body) });
  }));
};

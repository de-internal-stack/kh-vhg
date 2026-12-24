import type { FastifyInstance } from 'fastify';
import { one, pool, rows, tx, J } from '../db.ts';
import { audit, bad, date, int, notFound, notify, oneOf, opt, router, scope, str, uuid, conflict, type User } from '../lib.ts';
export async function loadPo(q: any, u: User, id: number) { const p: any[] = [id]; const s = scope(u, p); const po = await one(q, `select po.*, f.name factory, f.full_name factory_full from purchase_orders po join factories f on f.id=po.factory_id where po.id=$1 and ${s.po}`, p); if (!po) throw notFound('Không tìm thấy PO hoặc bạn không có quyền xem'); return po; }
const SHIP = `(select count(*)::int from ncrs n where n.po_id=po.id and n.status<>'closed') open_ncrs, (select jsonb_build_object('reason',e.reason,'at',e.at,'by',u.name,'ncrs',e.open_ncrs) from ship_exceptions e join users u on u.id=e.by_user where e.po_id=po.id and e.revoked_at is null order by e.id desc limit 1) ship_exception`;
export default (app: FastifyInstance) => {
  const r = router(app);
  r('GET', '/pos', null, async ({ user, query }) => {
    const p: any[] = []; const s = scope(user, p); let w = s.po; if (query.q) { p.push(`%${String(query.q).slice(0, 100)}%`); w += ` and (po.code||' '||po.product||' '||po.buyer ilike $${p.length} or f.name ilike $${p.length} or exists(select 1 from po_lines l where l.po_id=po.id and l.code ilike $${p.length}))`; }
    if (query.status) { p.push(String(query.status)); w += ` and po.status=$${p.length}`; }
    return rows(pool, `select po.id,po.code,po.product,po.product_type,po.buyer,po.etd,po.status,f.name factory, (select coalesce(sum(qty),0) from po_lines l where l.po_id=po.id) qty, ${SHIP},
      (select jsonb_object_agg(status,n) from (select i.status,count(*)::int n from inspection_pos ip join inspections i on i.id=ip.inspection_id where ip.po_id=po.id and i.status<>'cancelled' group by 1) x) counts
      from purchase_orders po join factories f on f.id=po.factory_id where ${w} order by po.status desc, po.etd nulls last, po.id limit 500`, p);
  });
  r('GET', '/pos/:id', null, async ({ user, params }) => {
    const id = int(params.id); const po = await loadPo(pool, user, id); const p: any[] = [id]; const s = scope(user, p);
    const [lines, inspections, ncrs, followers, ship] = await Promise.all([rows(pool, 'select * from po_lines where po_id=$1 order by no', [id]),
      rows(pool, `select i.id,i.code,i.status,i.result,i.due_date,i.progress_done,i.progress_total,t.name template,t.grp,v.version,u.name assignee,u.color from inspection_pos x join inspections i on i.id=x.inspection_id join templates t on t.id=i.template_id join template_versions v on v.id=i.template_version_id join users u on u.id=i.assigned_to where x.po_id=$1 and ${s.insp} order by i.created_at desc`, p),
      rows(pool, 'select id,code,title,severity,status,created_at from ncrs where po_id=$1 order by created_at desc', [id]), rows(pool, 'select u.id,u.name,u.color from po_followers f join users u on u.id=f.user_id where po_id=$1', [id]), one(pool, `select ${SHIP} from purchase_orders po where id=$1`, [id])]);
    return { ...po, ...ship, lines, inspections, ncrs, followers };
  });
  const savePo = async (q: any, user: User, b: any, id?: number) => {
    const code = str(b.code, 'số PO', 60), factory = int(b.factory_id, 'Nhà máy'); if (user.factories.length && !user.factories.includes(factory)) throw bad('Nhà máy ngoài phạm vi của bạn');
    const vals = [code, str(b.product, 'sản phẩm'), opt(b.product_type, 100), factory, str(b.buyer, 'khách hàng', 200), b.etd ? date(b.etd, 'ETD') : null, opt(b.note), b.status ? oneOf(b.status, ['open', 'closed'], 'Trạng thái') : 'open'];
    const po = id ? await one(q, 'update purchase_orders set code=$1,product=$2,product_type=$3,factory_id=$4,buyer=$5,etd=$6,note=$7,status=$8,updated_at=now() where id=$9 returning id', [...vals, id]) : await one(q, 'insert into purchase_orders(code,product,product_type,factory_id,buyer,etd,note,status,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id', [...vals, user.id]);
    if (Array.isArray(b.lines)) {
      if (b.lines.length > 500) throw bad('Tối đa 500 dòng PO'); await q.query('delete from po_lines where po_id=$1 and no>$2', [po.id, b.lines.length]);
      for (const [k, l] of b.lines.entries()) { const qty = Number(l.qty); if (!Number.isFinite(qty) || qty < 0) throw bad(`Dòng ${k + 1}: số lượng không hợp lệ`); await q.query('insert into po_lines(po_id,no,code,name,qty,unit,part) values($1,$2,$3,$4,$5,$6,$7) on conflict(po_id,no) do update set code=excluded.code,name=excluded.name,qty=excluded.qty,unit=excluded.unit,part=excluded.part', [po.id, k + 1, str(l.code, `mã hàng dòng ${k + 1}`, 120), opt(l.name, 300) ?? l.code, qty, opt(l.unit, 20) ?? 'pcs', opt(l.part, 80)]); }
    }
    await audit(q, user, id ? 'po.update' : 'po.create', 'po', po.id, { code }); return po;
  };
  r('POST', '/pos', 'po.manage', async ({ user, body }) => tx(q => savePo(q, user, body)));
  r('PUT', '/pos/:id', 'po.manage', async ({ user, body, params }) => { const id = int(params.id); await loadPo(pool, user, id); return tx(q => savePo(q, user, body, id)); });
  r('PUT', '/pos/:id/followers', 'inspection.assign', async ({ user, body, params }) => { const id = int(params.id); const po = await loadPo(pool, user, id); const ids = (body.users ?? []).map((x: any) => uuid(x)); await tx(async q => { const old = (await rows(q, 'delete from po_followers where po_id=$1 returning user_id', [id])).map(x => x.user_id); await q.query('insert into po_followers select $1,id from users where id=any($2)', [id, ids]); await notify(q, ids.filter((x: string) => !old.includes(x)), `Bạn được thêm theo dõi ${po.code}`, `/pos/${id}`, user.id); await audit(q, user, 'po.followers', 'po', id, { ids }); }); });
  r('POST', '/pos/:id/ship-exception', 'ship.exception', async ({ user, body, params }) => { const id = int(params.id); const po = await loadPo(pool, user, id); const reason = str(body.reason, 'lý do', 1000); return tx(async q => {
    const open = await rows(q, "select code,title from ncrs where po_id=$1 and status<>'closed'", [id]); if (!open.length) throw conflict('PO không còn NCR mở, không cần duyệt ngoại lệ');
    await q.query('insert into ship_exceptions(po_id,reason,by_user,open_ncrs) values($1,$2,$3,$4)', [id, reason, user.id, J(open)]); await audit(q, user, 'po.ship_exception', 'po', id, { code: po.code, reason, open });
    await notify(q, (await rows(q, 'select user_id from po_followers where po_id=$1', [id])).map(x => x.user_id), `${user.name} duyệt xuất hàng ngoại lệ ${po.code}: ${reason}`, `/pos/${id}`, user.id);
  }); });
  // ── Danh mục ──
  r('GET', '/factories', null, async () => rows(pool, 'select * from factories order by active desc,name'));
  r('GET', '/products', null, async () => rows(pool, 'select * from products order by active desc,code limit 2000'));
  const codeRe = (v: any) => { const c = str(v, 'mã', 60); if (!/^[\p{L}\p{N} ._+\/#"-]+$/u.test(c)) throw bad('Mã có ký tự không hợp lệ'); return c; };
  r('POST', '/factories', 'catalog.manage', async ({ user, body }) => { const f = await one(pool, 'insert into factories(code,name,full_name) values($1,$2,$3) returning *', [codeRe(body.code), str(body.name, 'tên'), opt(body.full_name)]); await audit(pool, user, 'factory.create', 'factory', f.id, f); return f; });
  r('PUT', '/factories/:id', 'catalog.manage', async ({ user, body, params }) => { const f = await one(pool, 'update factories set code=$2,name=$3,full_name=$4,active=$5 where id=$1 returning *', [int(params.id), codeRe(body.code), str(body.name, 'tên'), opt(body.full_name), body.active !== false]); if (!f) throw notFound(); await audit(pool, user, 'factory.update', 'factory', f.id, f); return f; });
  r('POST', '/products', 'catalog.manage', async ({ user, body }) => { const f = await one(pool, 'insert into products(code,name,type,unit) values($1,$2,$3,$4) returning *', [codeRe(body.code), str(body.name, 'tên'), opt(body.type, 100), opt(body.unit, 20)]); await audit(pool, user, 'product.create', 'product', f.id, f); return f; });
  r('PUT', '/products/:id', 'catalog.manage', async ({ user, body, params }) => { const f = await one(pool, 'update products set code=$2,name=$3,type=$4,unit=$5,active=$6 where id=$1 returning *', [int(params.id), codeRe(body.code), str(body.name, 'tên'), opt(body.type, 100), opt(body.unit, 20), body.active !== false]); if (!f) throw notFound(); await audit(pool, user, 'product.update', 'product', f.id, f); return f; });
  r('GET', '/catalogs', null, async () => rows(pool, "select c.*, coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'value',i.value,'label',i.label,'upTo',i.up_to,'tone',i.tone,'active',i.active) order by i.sort,i.id) from catalog_items i where i.catalog_code=c.code),'[]') items from catalogs c order by name"));
  r('PUT', '/catalogs/:code', 'catalog.manage', async ({ user, body, params }) => {
    const code = String(params.code); if (!/^[A-Za-z0-9_]{2,40}$/.test(code)) throw bad('Mã danh mục chỉ gồm chữ không dấu, số, gạch dưới'); const kind = oneOf(body.kind ?? 'list', ['list', 'range'], 'Loại danh mục'); const items: any[] = body.items ?? []; if (items.length > 2000) throw bad('Tối đa 2000 mục');
    const seen = new Set<string>(); items.forEach((i, k) => { const key = `${i.value}|${i.upTo ?? ''}`; if (seen.has(key)) throw bad(`Dòng ${k + 1} bị trùng`); seen.add(key); if (kind === 'range' && !Number.isFinite(Number(i.upTo ?? NaN))) throw bad(`Dòng ${k + 1}: cần ngưỡng "đến"`); });
    await tx(async q => { await q.query('insert into catalogs(code,name,kind,description) values($1,$2,$3,$4) on conflict(code) do update set name=excluded.name,kind=excluded.kind,description=excluded.description', [code, str(body.name, 'tên danh mục'), kind, opt(body.description)]); await q.query('delete from catalog_items where catalog_code=$1', [code]);
      for (const [k, i] of items.entries()) await q.query('insert into catalog_items(catalog_code,value,label,up_to,tone,sort,active) values($1,$2,$3,$4,$5,$6,$7)', [code, str(String(i.value ?? ''), `giá trị dòng ${k + 1}`), opt(String(i.label ?? '')) ?? String(i.value), kind === 'range' ? Number(i.upTo) : null, i.tone || null, k, i.active !== false]); await audit(q, user, 'catalog.save', 'catalog', code, { items: items.length }); });
  });
  r('DELETE', '/catalogs/:code', 'catalog.manage', async ({ user, params }) => { const u = await one(pool, "select 1 from template_versions where status<>'archived' and (position('\"catalog\": \"'||$1||'\"' in form_schema::text)>0 or position('\\\"'||$1||'\\\"' in form_schema::text)>0) limit 1", [params.code]); if (u) throw conflict('Danh mục đang được mẫu phiếu sử dụng'); await pool.query('delete from catalogs where code=$1', [params.code]); await audit(pool, user, 'catalog.delete', 'catalog', params.code); });
};

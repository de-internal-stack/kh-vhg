create extension if not exists pg_trgm;
-- ── Định danh & quyền ──
create table roles(id text primary key, name text not null);
create table permissions(id text primary key, label text not null, grp text not null);
create table role_permissions(role_id text references roles on delete cascade, permission_id text references permissions on delete cascade, primary key(role_id, permission_id));
create table users(
  id uuid primary key default gen_random_uuid(), username text not null unique, name text not null, role_id text not null references roles,
  password_hash text not null, org text, color text not null default '#0b7a6d', active boolean not null default true, must_change_password boolean not null default false,
  scope_factories int[] not null default '{}', failed_logins int not null default 0, locked_until timestamptz, created_at timestamptz not null default now());
create table user_permissions(user_id uuid references users on delete cascade, permission_id text references permissions on delete cascade, granted boolean not null, primary key(user_id, permission_id));
create table sessions(token_hash text primary key, user_id uuid not null references users on delete cascade, created_at timestamptz not null default now(), expires_at timestamptz not null, user_agent text);
create index on sessions(user_id);
-- ── Danh mục ──
create table factories(id serial primary key, code text not null unique, name text not null, full_name text, active boolean not null default true);
create table products(id serial primary key, code text not null unique, name text not null, type text, unit text, active boolean not null default true);
create table catalogs(code text primary key, name text not null, kind text not null default 'list' check(kind in('list','range')), description text);
create table catalog_items(id serial primary key, catalog_code text not null references catalogs on delete cascade, value text not null, label text not null, up_to numeric, tone text, sort int not null default 0, active boolean not null default true, unique(catalog_code, value, up_to));
create table purchase_orders(
  id serial primary key, code text not null unique, product text not null, product_type text, factory_id int not null references factories, buyer text not null, etd date, note text,
  status text not null default 'open' check(status in('open','closed')), created_by uuid references users, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on purchase_orders(factory_id); create index on purchase_orders(etd);
create index po_search on purchase_orders using gin((code||' '||product||' '||buyer) gin_trgm_ops);
create table po_lines(id serial primary key, po_id int not null references purchase_orders on delete cascade, no int not null, code text not null, name text not null, qty numeric not null check(qty>=0), unit text not null default 'pcs', part text, product_id int references products, unique(po_id,no));
create table po_followers(po_id int references purchase_orders on delete cascade, user_id uuid references users on delete cascade, primary key(po_id,user_id));
create index on po_followers(user_id);
create table ship_exceptions(id serial primary key, po_id int not null references purchase_orders on delete cascade, reason text not null, by_user uuid not null references users, at timestamptz not null default now(), open_ncrs jsonb not null, revoked_at timestamptz);
-- ── Template Registry ──
create table templates(
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, grp text not null default 'Khác', description text, doc_code text,
  scope jsonb not null default '{}', active boolean not null default true, created_by uuid references users, created_at timestamptz not null default now());
create table template_versions(
  id uuid primary key default gen_random_uuid(), template_id uuid not null references templates on delete cascade, version int not null,
  status text not null default 'draft' check(status in('draft','pending','published','archived')),
  form_schema jsonb not null, rule_definitions jsonb not null default '[]', workflow_definition jsonb not null, rev int not null default 1,
  change_note text, reject_reason text, restored_from int, effective_from timestamptz, created_by uuid references users, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  submitted_by uuid references users, submitted_at timestamptz, approved_by uuid references users, approved_at timestamptz, archived_at timestamptz, unique(template_id, version));
create unique index one_working_version on template_versions(template_id) where status in('draft','pending');
create index on template_versions(template_id, status, effective_from);
create table report_templates(id uuid primary key default gen_random_uuid(), template_id uuid not null references templates on delete cascade, name text not null, active boolean not null default true, is_default boolean not null default false, created_by uuid references users, created_at timestamptz not null default now());
create table report_versions(
  id uuid primary key default gen_random_uuid(), report_id uuid not null references report_templates on delete cascade, version int not null, status text not null default 'draft' check(status in('draft','published')),
  layout jsonb not null, template_version int not null, rev int not null default 1, created_by uuid references users, created_at timestamptz not null default now(), published_by uuid references users, published_at timestamptz, unique(report_id, version));
create unique index one_report_draft on report_versions(report_id) where status='draft';
-- ── Vận hành ──
create sequence inspection_seq; create sequence ncr_seq; create sequence capa_seq;
create table inspections(
  id uuid primary key default gen_random_uuid(), code text not null unique, template_id uuid not null references templates, template_version_id uuid not null references template_versions,
  po_id int not null references purchase_orders, assigned_to uuid not null references users, created_by uuid not null references users, due_date date not null, note text,
  status text not null default 'assigned' check(status in('assigned','draft','submitted','approved','returned','cancelled')), result text, level_idx int not null default 0, levels jsonb,
  data jsonb not null default '{}', context jsonb not null, rev int not null default 1, progress_done int not null default 0, progress_total int not null default 0, ncr_proposals jsonb not null default '[]',
  parent_id uuid references inspections, ncr_id uuid, return_reason text, submit_count int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), submitted_at timestamptz, approved_at timestamptz, search text not null default '');
create index on inspections(assigned_to, status); create index on inspections(status, due_date); create index on inspections(template_id); create index on inspections(template_version_id); create index on inspections(created_at desc);
create index insp_search on inspections using gin(search gin_trgm_ops);
create table inspection_pos(inspection_id uuid references inspections on delete cascade, po_id int references purchase_orders, primary key(inspection_id, po_id));
create index on inspection_pos(po_id);
create table inspection_followers(inspection_id uuid references inspections on delete cascade, user_id uuid references users on delete cascade, primary key(inspection_id, user_id));
create index on inspection_followers(user_id);
-- Giá trị chính thức trải phẳng theo trường/ô, để tìm kiếm và thống kê.
create table inspection_answers(inspection_id uuid not null references inspections on delete cascade, field_id text not null, row_id text not null default '', col_id text not null default '', row_no int, value jsonb, text_value text, num_value numeric, primary key(inspection_id, field_id, row_id, col_id));
create index on inspection_answers(field_id, col_id, text_value text_pattern_ops); create index on inspection_answers(field_id, col_id, num_value) where num_value is not null;
create table inspection_snapshots(id uuid primary key default gen_random_uuid(), inspection_id uuid not null references inspections on delete cascade, kind text not null check(kind in('submit','approve')), seq int not null, payload jsonb not null, sha256 text not null, created_by uuid references users, created_at timestamptz not null default now(), unique(inspection_id, seq));
create table approval_history(id bigserial primary key, inspection_id uuid not null references inspections on delete cascade, action text not null, level_idx int, level_name text, by_user uuid references users, note text, at timestamptz not null default now(), meta jsonb not null default '{}');
create index on approval_history(inspection_id, at);
create table ncrs(
  id uuid primary key default gen_random_uuid(), code text not null unique, inspection_id uuid references inspections, po_id int not null references purchase_orders, rule_id text, row_id text, title text not null, description text not null default '',
  severity text not null check(severity in('critical','major','minor')), status text not null default 'open' check(status in('open','in-progress','closed')), disposition text check(disposition in('rework','repair','use-as-is','reject','return')), resolution text,
  due_date date, created_by uuid references users, created_at timestamptz not null default now(), closed_by uuid references users, closed_at timestamptz);
create index on ncrs(po_id, status); create index on ncrs(inspection_id); create unique index ncr_from_rule on ncrs(inspection_id, rule_id, coalesce(row_id,'')) where rule_id is not null;
alter table inspections add foreign key(ncr_id) references ncrs;
create table ncr_followers(ncr_id uuid references ncrs on delete cascade, user_id uuid references users on delete cascade, primary key(ncr_id,user_id));
create table capas(id uuid primary key default gen_random_uuid(), code text not null unique, ncr_id uuid references ncrs, po_id int references purchase_orders, whys text[] not null, corrective text not null, preventive text not null, responsible uuid not null references users, due_date date not null, status text not null default 'open' check(status in('open','closed')), close_note text, created_by uuid references users, created_at timestamptz not null default now(), closed_by uuid references users, closed_at timestamptz);
create index on capas(status, due_date);
create table attachments(id uuid primary key, inspection_id uuid references inspections on delete cascade, ncr_id uuid references ncrs on delete cascade, mime text not null, size int not null, sha256 text not null, storage_key text not null, taken_at timestamptz, uploaded_by uuid not null references users, created_at timestamptz not null default now(), check(num_nonnulls(inspection_id, ncr_id)=1));
create index on attachments(inspection_id); create index on attachments(ncr_id);
-- ── Hệ thống ──
create table sync_operations(op_id uuid primary key, user_id uuid not null references users, inspection_id uuid not null, type text not null, body_hash text not null, status text not null, response jsonb not null, at timestamptz not null default now());
create index on sync_operations(user_id, at desc);
create table audit_logs(id bigserial primary key, at timestamptz not null default now(), user_id uuid references users, action text not null, entity text not null, entity_id text, detail jsonb not null default '{}', ip text);
create index on audit_logs(entity, entity_id); create index on audit_logs(at desc);
create table notifications(id bigserial primary key, user_id uuid not null references users on delete cascade, text text not null, link text, read boolean not null default false, at timestamptz not null default now());
create index on notifications(user_id, read, at desc);
create table settings(key text primary key, value jsonb not null);

-- ── Bất biến ở tầng database ──
create function forbid_change() returns trigger language plpgsql as $$ begin raise exception 'Bản ghi % không được sửa hoặc xóa', tg_table_name using errcode='23001'; end $$;
create trigger audit_immutable before update or delete on audit_logs for each row execute function forbid_change();
create trigger snapshot_immutable before update on inspection_snapshots for each row execute function forbid_change();
create function guard_template_version() returns trigger language plpgsql as $$ begin
  if tg_op='DELETE' then if old.status in('published','archived') then raise exception 'Không xóa phiên bản đã phát hành' using errcode='23001'; end if; return old; end if;
  if old.status<>'draft' and (new.form_schema is distinct from old.form_schema or new.rule_definitions is distinct from old.rule_definitions or new.workflow_definition is distinct from old.workflow_definition or new.version<>old.version or new.template_id<>old.template_id)
    then raise exception 'Phiên bản template không ở trạng thái nháp, không được sửa nội dung' using errcode='23001'; end if;
  if (old.status='published' and new.status not in('published','archived')) or (old.status='archived' and new.status<>'archived') then raise exception 'Chuyển trạng thái template không hợp lệ' using errcode='23001'; end if;
  return new; end $$;
create trigger template_version_guard before update or delete on template_versions for each row execute function guard_template_version();
create function guard_report_version() returns trigger language plpgsql as $$ begin if old.status='published' then raise exception 'Phiên bản báo cáo đã phát hành không được sửa' using errcode='23001'; end if; return case tg_op when 'DELETE' then old else new end; end $$;
create trigger report_version_guard before update or delete on report_versions for each row execute function guard_report_version();
create function guard_inspection() returns trigger language plpgsql as $$ begin
  if new.template_version_id<>old.template_version_id then raise exception 'Phiên bản template của phiếu đã khóa' using errcode='23001'; end if;
  if old.status='approved' and (new.data is distinct from old.data or new.status<>'approved' or new.result is distinct from old.result) then raise exception 'Phiếu đã duyệt không được sửa' using errcode='23001'; end if;
  return new; end $$;
create trigger inspection_guard before update on inspections for each row execute function guard_inspection();

insert into roles values('admin','Admin'),('lead','Lead QC'),('qc','Nhân viên QC'),('mer','Merchandiser');
insert into permissions(id,label,grp) values
 ('admin.users','Quản lý tài khoản và phân quyền','Hệ thống'),('admin.settings','Cài đặt hệ thống','Hệ thống'),('catalog.manage','Quản lý danh mục','Hệ thống'),('audit.view','Xem nhật ký thao tác','Hệ thống'),
 ('template.design','Thiết kế mẫu phiếu và báo cáo','Mẫu phiếu'),('template.approve','Duyệt và phát hành mẫu phiếu','Mẫu phiếu'),
 ('po.manage','Tạo và sửa PO','Vận hành'),('inspection.assign','Giao phiếu kiểm tra','Vận hành'),('inspection.perform','Thực hiện kiểm tra','Vận hành'),('inspection.approve','Duyệt hoặc trả lại phiếu','Vận hành'),('inspection.viewAll','Xem mọi PO và phiếu trong phạm vi','Vận hành'),
 ('ncr.create','Tạo NCR','Chất lượng'),('ncr.manage','Xử lý và đóng NCR','Chất lượng'),('capa.manage','Quản lý CAPA','Chất lượng'),('ship.exception','Duyệt ngoại lệ xuất hàng','Chất lượng'),('report.export','Xuất báo cáo','Báo cáo'),('stats.view','Xem thống kê và nhân sự','Báo cáo');
insert into role_permissions select 'admin',id from permissions;
insert into role_permissions select 'lead',id from permissions where id not in('admin.users','admin.settings','audit.view');
insert into role_permissions values('qc','inspection.perform'),('qc','ncr.create'),('qc','report.export'),('mer','report.export');
insert into settings values('company','{"name":"CÔNG TY CỔ PHẦN XUẤT NHẬP KHẨU VIỆT HỒNG","nameEn":"VIET HONG EXPORT - IMPORT JOINT STOCK COMPANY","address":""}'),('policy','{"selfApproveTemplate":false}');

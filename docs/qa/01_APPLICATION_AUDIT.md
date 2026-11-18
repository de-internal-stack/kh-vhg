# 01 — Application Audit (VHG QC)

Ngày kiểm thử: 2026-11-18 · Phạm vi: mã nguồn `d:\_app_qc_vhg\main` (bản chụp lúc kiểm thử) · Môi trường: Windows 10, Node 24.19, PostgreSQL 16 (cluster dev cổng 55432), Chromium (Playwright 1.65).

> Lưu ý: thư mục dự án **không phải git repository**, nên không có commit hash để gắn kết quả. Trong lúc kiểm thử, `apps/api/src/app.ts` bị sửa (16:10, thêm `APP_EXTRA_ORIGINS`) bởi một phiên làm việc khác. QA không sửa file này. Kết quả áp dụng cho mã nguồn tại thời điểm chạy test.

## 1. Mục đích & người dùng
PWA **offline-first** cho bộ phận QC (kiểm hàng nội thất). Người dùng làm phiếu kiểm tra tại nhà máy, kể cả khi mạng yếu, rồi đồng bộ lên server; Lead duyệt phiếu, quản lý NCR/CAPA và đóng container. Dữ liệu PO được Base Service đẩy sang qua webhook.

| Vai trò | Số tài khoản demo | Quyền chính (server kiểm tra trong `sync/rules.ts`) |
|---|---|---|
| admin | 2 | Mọi quyền, quản lý tài khoản, audit log, webhook events |
| lead | 2 | Tạo/giao phiếu, duyệt/trả lại, NCR/CAPA, PO, đóng container |
| qc | 6 | Làm/nộp phiếu được giao, tạo NCR của mình, ảnh, checklist container |
| mer (Merchandiser) | 2 | Chỉ xem phiếu đang theo dõi; được theo dõi/bỏ theo dõi |

## 2. Kiến trúc
```
Trình duyệt (PWA) ── legacy/app.js (UI prototype, hàm global, innerHTML)
   │                 apps/web/src (TS): IndexedDB per-user, sync engine, ảnh, SW
   │ HTTPS (Caddy: TLS, CSP, HSTS, nén, giới hạn body 30 MB)
   ▼
apps/api (Fastify 5 + Prisma 6 + zod) ── PostgreSQL 16 (JSONB payload + cột typed)
                                       └─ Object storage: FS (dev) / S3 SeaweedFS (prod)
Base Service ──webhook──▶ /api/v1/webhooks/base-service/po
```
- Đồng bộ: `POST /sync/push` (mutation idempotent theo `mutationId`, phát hiện xung đột theo field-version), `GET /sync/pull` (change feed theo `seq`, lọc phạm vi bằng SQL).
- Triển khai: Docker Compose (caddy, api, postgres, seaweedfs), API chạy `prisma migrate deploy` khi khởi động, có healthcheck, script backup/restore.

## 3. Function inventory
| Nhóm | Chức năng | Nguồn | Trạng thái theo checklist dự án |
|---|---|---|---|
| Auth | Đăng nhập/đăng xuất, phiên cookie HttpOnly, đổi mật khẩu, phiên offline 7 ngày | `auth/*`, `web/core/auth.ts` | Có |
| Phiếu kiểm tra | Tạo & giao (Lead), làm 8 loại phiếu, nháp/nộp/duyệt/trả lại, lịch sử, người theo dõi | `legacy/app.js`, `rules.ts` | Có |
| NCR / CAPA | Tạo NCR từ lỗi checklist, xử lý, CAPA | như trên | Có |
| Đóng container | Lệnh, checklist, ảnh | như trên | Có (DB demo **không có** lệnh nào) |
| PO | Danh sách, chi tiết, tiến độ PO (Mer), nhận PO từ webhook, upsert PO (Lead/Admin) | `admin/routes.ts`, `webhooks/*` | Có |
| Ảnh | Chụp/nén, upload idempotent, thumbnail, xoá EXIF/GPS, GC ảnh mồ côi | `attachments/*`, `web/core` | Có |
| Offline | IndexedDB, hàng đợi, xung đột, SW cache, sao lưu dữ liệu chưa đồng bộ | `web/src/core`, `sw` | Có |
| Quản trị | User CRUD, audit log, webhook events + replay | `admin/*` | Có (chỉ API; UI Cài đặt/Danh mục từ prototype) |
| Báo cáo | In / PDF qua cửa sổ in | legacy | Có |
| — | Xuất Excel/Word, Web Push, song ngữ | — | **TODO** (chưa làm) |

## 4. API (17 route, xem `docs/API.md`, Swagger `/api/docs`)
`/api/health` · auth: `login`, `logout`, `me`, `change-password` · sync: `push`, `pull`, `conflicts`, `conflicts/:id/resolve` · attachments: `PUT/GET /attachments/:id`, `GET /files/:id/:variant` · admin: `users` (GET/POST/PATCH), `pos/:id` (PUT), `audit`, `webhook-events` (+replay) · webhook: `POST /webhooks/base-service/po`.

## 5. Database
14 bảng (users, sessions, purchase_orders, po_lines, inspections, ncrs, capas, container_loads, notifications, ship_exceptions, attachments, processed_mutations, sync_conflicts, audit_log, webhook_events). Có PK, FK `inspections.po_id`, `inspections.assigned_to`, `notifications.to_user`, `po_lines.po_id`, `sessions.user_id`; unique `username`, `token_hash`, `(po_id,no)`; index theo `seq`. 3 migration. **DB dev `vhgqc` đang thiếu migration `20261118090000_po_custom_fields`** (BUG-05).

## 6. Dữ liệu giả / chưa hoàn thiện
- `SEED_DEMO=true` nạp dữ liệu demo từ prototype (11 user, 18 PO, 16–17 phiếu, 5 NCR). Mật khẩu demo dùng chung.
- Ánh xạ trường PO từ Base Service mới kiểm với 2 payload mẫu; cần dữ liệu thật để xác nhận.
- Công thức trong biểu mẫu (KL, tổng lỗi, ΔE…) chỉ tính ở client; server không tính lại (APP_AUDIT A-20).

## 7. Giả định cần khách hàng xác nhận
1. Lead/Admin được xoá NCR, và NCR đã xoá **không** được tạo lại với cùng mã (QA coi hành vi hiện tại là lỗi: BUG-04).
2. Ngưỡng hiệu năng: ≤ 50 người dùng đồng thời, đồng bộ tăng dần p95 < 1 s, đồng bộ lần đầu < 10 s (đề xuất, chưa phải SLA).
3. Kết quả công thức biểu mẫu (AQL, ΔE, tổng lỗi): chưa có bảng Expected Result từ khách hàng nên QA **không** kết luận đúng/sai (BLOCKED).

# 04 — Security Remediation Plan

**Trạng thái: CHỜ PHÊ DUYỆT.** Chưa có thay đổi mã nguồn nào. Sau phê duyệt: làm trên branch riêng `security/remediation-2026-11` (cần khởi tạo Git trước — xem P0-0), theo thứ tự Critical → Low, mỗi fix kèm test tự động trong `apps/api/test/security.test.ts` / e2e.

Effort: ngày công (d) cho 1 dev quen codebase.

## P0 — Xử lý ngay, bắt buộc trước Production

| ID | Task | Vuln | Phạm vi thay đổi | Phụ thuộc | Effort | Acceptance criteria |
|---|---|---|---|---|---|---|
| P0-0 | Khởi tạo Git, commit baseline, bật gitleaks pre-commit | 21 | repo | — | 0.25d | Có commit baseline; `.env` không bị track |
| P0-1 | Kiểm tra quyền xem trước mọi nhánh conflict/idempotency trong push; không trả/lưu `serverData` khi không có quyền | 01, 23 | `sync/push.ts`, hàm `canView(collection,id)` chung tái dùng SCOPE_SQL (`pull.ts`, `attachments/access.ts`) | — | 1–1.5d | T01, T02 → `rejected`, không có `serverData`; conflicts không chứa payload ngoài scope; test cũ vẫn xanh |
| P0-2 | Siết quy tắc `followers`: phải có quyền xem; non-ops chỉ thêm/bớt chính mình | 03 | `sync/rules.ts` (inspections, ncrs) | P0-1 (hàm canView) | 0.5d | T03, T04 → `rejected`; follow/unfollow hợp lệ vẫn chạy (e2e flows) |
| P0-3 | Validate tham chiếu ảnh trong payload (regex + quyền xem attachment); bỏ `viaReferencingNcr` LIKE | 04, 02 | `sync/rules.ts`/`push.ts`, `attachments/routes.ts` | P0-1 | 1d | T11 bước cuối 404; NCR từ checklist-fail vẫn hiển thị ảnh gốc (test nghiệp vụ) |
| P0-4 | Escape toàn bộ sink XSS trong `legacy/app.js` (danh sách VULN-02), printReport dùng `esc`; photo URL qua whitelist | 02 | `apps/web/public/legacy/app.js` (chỉ thêm `esc()`, không đổi bố cục/nghiệp vụ) | — | 2–3d | Playwright: payload XSS ở mọi trường text không thực thi trên mọi màn hình + in; snapshot UI không đổi |
| P0-5 | Tách role PostgreSQL (owner/app/ro/etl), migration chạy bằng owner trong job riêng | 05, 15 | `deploy/docker-compose.yml`, script init SQL, `Dockerfile.api` CMD | — | 1d | app user `rolsuper=false`, không DELETE/UPDATE được `audit_logs`; smoke + backup/restore drill PASS |
| P0-6 | Rotate toàn bộ secret, xoá `ADMIN_PASSWORD` khỏi `deploy/.env` sau seed, gỡ origin tunnel, cấu hình `.env` Production (NODE_ENV=production, SEED_DEMO=false, LOGIN_RATE_MAX mặc định) | 21 | `.env` (không commit) | — | 0.25d | Checklist 06 mục Secret đạt |

## P1 — Trước Go-live

| ID | Task | Vuln | Phạm vi | Effort | Acceptance |
|---|---|---|---|---|---|
| P1-1 | Bỏ `unsafe-inline` trong `script-src`: chuyển `onclick` inline sang event delegation `data-action` (hoặc nonce) | 07 | `legacy/app.js` (cơ học), `Caddyfile` | 3–4d | CSP không còn `unsafe-inline` cho script; e2e đầy đủ PASS |
| P1-2 | Notification do server sinh / kiểm tra `to` thuộc người liên quan; giới hạn text | 06 | `rules.ts` | 0.5d | T05 → `rejected` cho người không liên quan |
| P1-3 | Webhook: bỏ query token, thêm HMAC + timestamp chống replay, enforce min length, redact URL query trong log | 10 | `webhooks/routes.ts`, `config.ts`, `app.ts` logger | 1d (+ phối hợp Base Service) | T10 → 401; test chữ ký sai/hết hạn → 401 |
| P1-4 | Khoá tạm theo tài khoản + chính sách mật khẩu mạnh hơn | 09 | `auth/routes.ts`, `password.ts`, bảng/ cột đếm lỗi (migration bổ sung) | 1d | T09: sau N lần sai → 429/423 kể cả mật khẩu đúng, tự mở sau thời gian |
| P1-5 | Logout xoá cache ảnh `vhgqc-files-v1`; cache theo user; mặc định wipe trên máy dùng chung | 08 | `sw.js`, `ui/logout.ts`, `main.ts` | 1d | Test e2e: user B đăng nhập sau A offline không xem được ảnh A |
| P1-6 | Hardening container + tách mạng; SeaweedFS bỏ quyền Admin, bật JWT, network internal | 12, 13 | `docker-compose.yml` | 1d | `docker inspect`: CapDrop ALL, NoNewPrivileges, giới hạn RAM/CPU; api không tới được 9333/8888 từ proxy |
| P1-7 | Backup mã hoá + off-site + lịch kiểm thử restore | 11 | `backup.sh`, `restore.sh`, runbook | 1d | Restore drill từ bản mã hoá off-site PASS, ghi RTO/RPO đo được |
| P1-8 | Ẩn Swagger & health chi tiết ở Production | 14, 19 | `app.ts` | 0.25d | `/api/docs` 404 ở prod; health public chỉ `{status}` |

## P2 — Ngắn hạn (1–2 sprint sau go-live)

| ID | Task | Vuln | Effort | Acceptance |
|---|---|---|---|---|
| P2-1 | Schema Zod theo collection (allowlist field) cho push | 20 | 2–3d | Field lạ từ non-ops bị `rejected`; không hồi sinh bản ghi đã xoá bởi non-ops |
| P2-2 | Phiên: idle + absolute timeout, trang quản lý phiên | 16 | 1d | Phiên quá hạn tuyệt đối → 401 |
| P2-3 | Nâng dependency (vitest 3.x, vite vá, theo dõi prisma), pin digest image, Trivy/OSV trong CI | 17 | 1d | `npm audit --omit=dev` không còn High; Trivy không Critical |
| P2-4 | Audit log append-only ra hệ thống ngoài, requestId, alert khi nhiều `forbidden` | 15 | 1–2d | Có dashboard/alert hoạt động |
| P2-5 | `sourcemap: 'hidden'`; `TRUST_PROXY` = IP proxy; idempotency theo (userId, mutationId) | 18, 22, 23 | 0.5d | `.map` không được phục vụ |

## P3 — Hardening dài hạn

- MFA (TOTP) cho admin/lead; SSO nếu doanh nghiệp có IdP.
- Mã hoá IndexedDB trên thiết bị; chính sách MDM cho máy dùng chung.
- Data retention & DPIA theo Nghị định 13/2023 (VULN-24); tối thiểu hoá danh bạ user phát xuống client.
- Pentest độc lập + DAST (OWASP ZAP) định kỳ trên staging; Semgrep trong CI.
- Rate limit theo user cho `/sync/push`, giới hạn tổng chi phí mỗi request.

## Rollback
Mỗi task là một commit riêng; thay đổi DB chỉ bổ sung (không xoá cột). Rollback = revert commit + redeploy image trước (tag theo commit). P0-5 (role DB) có script đảo ngược (GRANT lại) và chạy thử trên staging + backup trước khi áp dụng.

## Tổng effort
P0 ≈ 6–8d · P1 ≈ 9–11d · P2 ≈ 6–8d.

---

## Nhật ký thực hiện P0 — 2026-11-18 (branch `security/remediation-2026-11`)

| Task | Trạng thái | Commit | Ghi chú / bằng chứng |
|---|---|---|---|
| P0-0 Git | ✅ Done | `2a3fb16` baseline | gitleaks **chưa** cài (NOT DONE) |
| P0-1 VULN-01 + VULN-23 | ✅ Fixed | `3855cb1` | `canViewRecord()` trong `sync/pull.ts`, gọi trong `push.ts` trước nhánh conflict; mutationId gắn với user. Test: `security.test.ts` VULN-01 (4 test) |
| P0-2 VULN-03 | ✅ Fixed | `3855cb1` | `assertFollowersChange()` trong `rules.ts`: giữ hành vi thêm người theo dõi của prototype, chỉ chặn xoá người khác; phạm vi xem do P0-1 chặn. Test: 3 test |
| P0-3 VULN-04 | ✅ Fixed | QA BUG-02 (`2a3fb16`) + `3855cb1` | `assertAttachmentRefs()` (QA) + `assertSafeUrls()` server-side. Test: 2 test |
| P0-4 VULN-02 | ✅ Fixed (chờ re-audit) | QA BUG-01 (`2a3fb16`) + `3855cb1` | QA escape 303 vị trí + test `legacy-escape.test.ts`; bổ sung: URL ảnh whitelist ở `thumbUrlOf`/`viewPhoto`, `onclick` dùng `data-*` (1705, 1962, 2129, 2738). E2E `QA-UI-XSS-02` PASS |
| P0-5 VULN-05 | ✅ Fixed | `2a3fb16` | `deploy/db/roles.sql`, service `migrate` + `db-roles`; kiểm thử trên stack Docker riêng: `current_user=vhgqc_app`, `rolsuper=false`, DELETE audit_logs / CREATE TABLE / COPY PROGRAM bị từ chối; health/seed/login OK |
| P0-6 VULN-21 | ◐ Một phần | (không commit — `.env`) | `deploy/.env`: xoá ADMIN_PASSWORD, gỡ origin tunnel, thêm APP_DB_PASSWORD. **Còn:** rotate secret khi dựng Production; tắt tunnel cloudflared đang chạy (chờ chủ dự án) |

**Kết quả kiểm thử sau sửa:** API 51/51 (gồm 9 test bảo mật mới), Web 15/15, build OK, E2E desktop-chromium 19/19 (DB `vhgqc_qa`).

**Rollback:** `git revert 3855cb1`; với P0-5 đặt lại `DATABASE_URL` của service `api` về user `vhgqc` và CMD cũ (`npx prisma migrate deploy && node dist/server.js`).

**Chưa triển khai:** stack Docker local `vhgqc` đang chạy vẫn là image/cấu hình cũ — cần `docker compose … up -d --build` sau khi chủ dự án đồng ý.

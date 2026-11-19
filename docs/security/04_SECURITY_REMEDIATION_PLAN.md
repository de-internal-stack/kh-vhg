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

## Nhật ký thực hiện P1 — 2026-11-18

| Task | Trạng thái | Commit | Bằng chứng |
|---|---|---|---|
| P1-1 VULN-07 CSP | ✅ Fixed | `7c0de1f` | `script-src 'self'` (không `unsafe-inline`); `inline-handlers.ts` (không eval, chặn hàm native/nguy hiểm); 14 handler có logic tách thành hàm; bỏ inline `<script>` ở chức năng in. E2E 27/27 chạy dưới CSP Production (preview gửi đúng header). `style-src 'unsafe-inline'` vẫn giữ (thuộc tính `style=""`) — rủi ro thấp, P3 |
| P1-2 VULN-06 | ✅ Fixed | `e898f65` | Thông báo của non-ops phải gắn phiếu/NCR mà người gửi **và** người nhận đều xem được. Test: 2 |
| P1-3 VULN-10 | ✅ Fixed (token header còn bật) | `e898f65` | Bỏ `?token=`; HMAC + timestamp ±5 phút; `BASE_WEBHOOK_REQUIRE_SIGNATURE` để bắt buộc HMAC khi Base Service hỗ trợ; secret ≥ 24; log che query. Test: 2 |
| P1-4 VULN-09 | ✅ Fixed | `e898f65` | Khoá sau 5 lần sai (15 phút, ×2, ≤ 24 h), admin đặt lại mật khẩu thì mở khoá; mật khẩu ≥ 10, chặn mật khẩu phổ biến / chứa username. Migration `20261118120000_login_lockout`. Test: 2 |
| P1-5 VULN-08 | ✅ Fixed | `b3d096a` | Xoá cache ảnh `vhgqc-files-v1` khi logout và mỗi lần login; tuỳ chọn xoá dữ liệu máy được chọn sẵn. E2E VULN-08 |
| P1-6 VULN-12/13 | ✅ Fixed (một phần VULN-13) | `5256c79` | `no-new-privileges`, `cap_drop: ALL`, giới hạn RAM/CPU/PID, API read-only rootfs; mạng `edge`/`data` (internal). Đã kiểm thử trên stack riêng: proxy không tới được Postgres/S3; tầng data không ra Internet. **Còn:** identity SeaweedFS vẫn có `Admin` (cần cho tạo bucket lần đầu), chưa bật JWT filer/volume |
| P1-7 VULN-11 | ✅ Fixed | `f0ceb90` | Backup mã hoá khoá công khai (RSA-4096 OAEP + AES-256 + HMAC), xoá bản rõ, off-site qua rclone, restore nhận `.tar.gz.enc`. Đã chạy thật trên stack local + phát hiện sửa 1 byte |
| P1-8 VULN-14/19 | ✅ Fixed | `e898f65` | Swagger tắt ở production (`API_DOCS=true` để bật); health public chỉ `{status}` — xác minh qua proxy trên stack thử |

**Kết quả kiểm thử sau P1:** API 56/56, Web 20/20, E2E 27/27 (desktop + mobile, dưới CSP Production).

**Cần chủ dự án làm khi triển khai:**
- `npx prisma migrate deploy` cho DB dev `vhgqc` (cột `failed_logins`, `locked_until`) — stack Docker tự chạy qua service `migrate`.
- Tạo cặp khoá backup (`backup-crypto.sh keygen`), đặt `BACKUP_PUBLIC_KEY`, cấu hình off-site.
- Thống nhất với Base Service ký HMAC rồi đặt `BASE_WEBHOOK_REQUIRE_SIGNATURE=true`.
- Mật khẩu người dùng hiện có < 10 ký tự vẫn đăng nhập được; chính sách áp dụng khi đặt/đổi mật khẩu.

## Nhật ký thực hiện P2 — 2026-11-18/19

| Task | Trạng thái | Commit | Bằng chứng / ghi chú |
|---|---|---|---|
| P2-1 VULN-20 mass assignment | ✅ Fixed | `583e13b` | `NON_OPS_FIELDS`: QC/Mer chỉ ghi được các trường mà UI tạo ra; trường lạ bị từ chối. Test: 2; E2E 27/27, không chặn nhầm |
| P2-2 VULN-16 phiên | ✅ Fixed | `add28bf` | Hạn tuyệt đối `SESSION_MAX_DAYS`=90; API xem phiên, đăng xuất thiết bị khác; admin thu hồi mọi phiên của một user. Test: 2. (Chưa có màn hình UI — dùng API) |
| P2-3 VULN-17 dependency | ◐ Mostly fixed | `f7606d5`, `4cc7777` | vitest 4.1.12, vite 6.4.6, tsx 4.23.15; ghim digest mọi image; CI `.github/workflows/security.yml` (test, audit, gitleaks, Trivy — SHA action đã đối chiếu; **chưa chạy** vì repo chưa lên GitHub). Còn chấp nhận: `deepmerge-ts` qua prisma CLI (cần prisma 7 → P3), `picomatch` (chưa có bản vá; chỉ tool build). Kéo theo một lỗi offline do `Vary: Origin` của vite mới → sửa SW `4cc7777` |
| P2-4 VULN-15 audit/alert | ✅ Fixed | `162b812` | `request_id` trên mọi dòng audit (migration `20261118140000`); cảnh báo `security.alert` + log warn khi dò quyền (≥20 lần từ chối/10 phút), brute force (≥20 lần đăng nhập sai/IP/10 phút), khi khoá tài khoản. Test: 2. Đẩy log ra hệ thống ngoài (Loki/ELK) là việc của hạ tầng |
| P2-5 VULN-18/22/23 | ✅ Fixed | `eeed27c`, `e33af52` | Source map ẩn, không có trong image; `TRUST_PROXY` = subnet cố định của mạng `edge` (Fastify 5 không nhận số hop). Test XFF giả mạo. VULN-23 đã xong ở P0 |

**Sự cố trong quá trình làm P2 (2026-11-18 ~18:20):** một lượt E2E chạy trong tiến trình shell mới, không có `DATABASE_URL`, nên `reset-demo` đã TRUNCATE **DB dev `vhgqc`**. Không có backup ngay trước sự cố; chủ dự án chọn tự khôi phục. Đã thêm chốt chặn (`5528720`): `reset-demo` chỉ chạy trên DB có tên kết thúc `_test`/`_qa`/`_e2e`, E2E bắt buộc có `DATABASE_URL`.

**Kết quả sau P2:** API 63/63, Web 21/21, E2E 27/27 (desktop + mobile, dưới CSP Production). `npm audit --omit=dev`: còn 1 HIGH đã chấp nhận (deepmerge-ts, chỉ CLI).

## Nhật ký thực hiện P3 — 2026-11-19

| Task | Trạng thái | Commit | Ghi chú |
|---|---|---|---|
| P3-a MFA (TOTP) | ✅ Done | `3ebf82d` | TOTP RFC 6238 viết trên `node:crypto`; secret mã hoá AES-GCM bằng `MFA_KEY`; chống dùng lại mã; 10 mã khôi phục; đăng nhập 2 bước; `MFA_REQUIRED_ROLES` (compose mặc định `admin`); admin đặt lại 2FA được. Test API 2, E2E 1. Sửa luôn lỗi hồi quy của P1-8 (trang Cài đặt đọc `/api/health`) |
| P3-b rate limit theo phiên | ✅ Done | `28ae107` | push 60/phút, pull 120/phút theo phiên. Test 1 |
| P3-c retention + NĐ13 | ✅ Done (kỹ thuật) | `47c6105` | `scripts/retention.ts`, `10_DATA_PROTECTION.md`. Các mục pháp lý cần doanh nghiệp xác nhận |
| P3-d Semgrep | ✅ Thêm vào CI | `ef80bec` | **Chưa chạy** (repo chưa lên GitHub; không chạy cục bộ vì ổ C gần đầy) |
| P3-e SeaweedFS chỉ quyền trên bucket ứng dụng | ⏸ Chưa xác minh | — | Thay đổi để trong `docs/security/pending-p3e-seaweedfs-bucket-scope.patch`. Docker daemon trên máy dev ngừng phản hồi lúc kiểm thử, nên **chưa commit** cấu hình hạ tầng chưa được thử. Áp dụng: `git apply`, rồi kiểm tra lần khởi động đầu (API tạo bucket) trên stack riêng |

### Đánh giá các hạng mục P3 chưa làm (đề xuất, chờ quyết định)

| Hạng mục | Đánh giá | Đề xuất |
|---|---|---|
| Nâng prisma 7 (loại `deepmerge-ts` HIGH) | Nâng cấp lớn: đổi cách cấu hình (`prisma.config.ts`), driver adapter, tạo client. Rủi ro hồi quy toàn bộ tầng dữ liệu; lỗ hổng hiện chỉ ảnh hưởng CLI | Làm thành một dự án riêng, có branch và chạy lại đầy đủ API/E2E/backup-restore; theo dõi bản vá 6.x |
| Mã hoá IndexedDB trên thiết bị | Cần khoá không lưu cùng dữ liệu (dẫn xuất từ mật khẩu, hoặc WebAuthn/PRF). Xung đột với yêu cầu mở app offline không cần mật khẩu trong 7 ngày | Quyết định nghiệp vụ trước: nếu máy dùng chung là rủi ro chính thì dùng MDM/khoá màn hình và giữ "xoá dữ liệu khi đăng xuất" mặc định (đã làm) |
| Bỏ `style-src 'unsafe-inline'` | Hàng trăm thuộc tính `style=""` trong UI legacy; rủi ro CSS injection thấp vì đã escape | Để lại; xử lý dần khi refactor UI |
| JWT cho filer/volume SeaweedFS | Đã cô lập mạng (P1-6); JWT cần thêm `security.toml` và quản lý khoá | Hoặc dùng S3 managed (AWS/R2…) ở Production, tắt SeaweedFS |
| SSO | Cần IdP của doanh nghiệp (Google Workspace / Microsoft Entra) | Làm khi có thông tin IdP |
| Pentest / DAST độc lập | Cần đơn vị hoặc người thực hiện được cấp phép, chạy trên staging | Đặt lịch trước hoặc ngay sau go-live |

**Kết quả kiểm thử sau P3:** API 67/67, Web 21/21, E2E 28/28 (dưới CSP Production).

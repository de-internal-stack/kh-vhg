# 01 — Báo cáo kiểm duyệt bảo mật (Security Audit Report)

**Ứng dụng:** VHG QC (PWA offline-first) — `d:\_app_qc_vhg\main`
**Ngày audit:** 2026-11-18 · **Giai đoạn:** Phase 1 (Discovery & Audit) + Phase 2 (Reporting)
**Phương thức:** chỉ đọc + kiểm thử động trên DB test cục bộ `vhgqc_test` (localhost:55432). Không sửa source code, không đụng Production.

---

## 1. Executive Summary

**Kết luận Production Readiness: 🔴 NO-GO.**

Nền tảng xác thực được làm khá tốt (scrypt, session token ngẫu nhiên lưu dạng hash, cookie HttpOnly, CSRF header, thu hồi phiên khi khoá user, API admin chặn đúng role). Tuy nhiên audit **đã xác nhận bằng PoC chạy thật** các lỗ hổng nghiêm trọng ở tầng phân quyền dữ liệu và frontend:

| # | Phát hiện | Mức | Trạng thái |
|---|---|---|---|
| VULN-01 | Bất kỳ user đã đăng nhập (kể cả Merchandiser) đọc được **mọi bản ghi** (phiếu, NCR, CAPA, thông báo của người khác) qua phản hồi "conflict" của `/sync/push` | CRITICAL | CONFIRMED |
| VULN-02 | **Stored XSS** lan rộng trong UI legacy (≈60 sink không escape): QC → chiếm phiên Lead/Admin; webhook PO → mọi user | CRITICAL | CONFIRMED (static + payload lưu được qua API) |
| VULN-03 | QC/Merchandiser tự thêm mình vào `followers` của phiếu bất kỳ → mở rộng phạm vi dữ liệu vĩnh viễn; xoá follower của người khác | HIGH | CONFIRMED |
| VULN-04 | Đọc ảnh của bản ghi khác bằng cách tạo NCR riêng tham chiếu `/files/<uuid>` | HIGH (khi kết hợp VULN-01) | CONFIRMED |
| VULN-05 | DB user của ứng dụng là PostgreSQL **superuser** | HIGH | CONFIRMED (cấu hình) |

Tổng cộng **24 phát hiện**: 2 Critical, 3 High, 8 Medium, 8 Low, 3 Informational — chi tiết tại [02_VULNERABILITY_REGISTER.md](02_VULNERABILITY_REGISTER.md).

Security Score: **46/100** ([08_SECURITY_SCORECARD.md](08_SECURITY_SCORECARD.md)) — điểm này **không** bù được các lỗi Critical/High chưa xử lý.

## 2. Phạm vi kiểm duyệt

| Trong phạm vi | Ngoài phạm vi / không kiểm được |
|---|---|
| `apps/api` (Fastify 5, Prisma 6, PostgreSQL 16) — toàn bộ 25 file src | Server Production thật, DNS, firewall, SSH (không có quyền) |
| `apps/web` (Vite, Dexie, service worker, `public/legacy/app.js` 3.203 dòng) | Thiết bị di động thật |
| `deploy/` (docker-compose, Caddyfile, Dockerfile, script backup/restore) | Base Service (bên gửi webhook) |
| Migration, schema Prisma, seed, `.env` (giá trị đã che) | Git history — **thư mục không phải Git repo** |
| Dependency (npm audit) | Quét image container (Trivy/Grype chưa cài) |

Các thư mục ngoài `main/` (prototype `vhg-qc.html`, `vhg-qc-mobile-app/`, `backups/`) chỉ được ghi nhận, không audit sâu.

## 3. Architecture Overview

```
Trình duyệt/PWA (legacy app.js + TS core, IndexedDB per-user, Service Worker)
   │ HTTPS, cookie vhg_sid (HttpOnly, SameSite=Lax) + X-Requested-With
   ▼
Caddy 2.8 (TLS, CSP, HSTS, static SPA) ──/api/*, /files/*──► API Fastify :3000 (non-root)
                                                                ├─► PostgreSQL 16 (user vhgqc = superuser)
                                                                └─► SeaweedFS S3 :8333 (ảnh)
Base Service ──POST /api/v1/webhooks/base-service/po (shared token)──► API
```

- Mô hình dữ liệu: các collection (inspections, ncrs, capas, loads, notifications, shipExceptions) lưu dạng `payload jsonb` + cột trích xuất để lọc scope. Đồng bộ push/pull, phân quyền ghi ở `apps/api/src/sync/rules.ts`, phân quyền đọc ở `apps/api/src/sync/pull.ts` (SCOPE_SQL).
- Vai trò: `admin`, `lead`, `qc`, `mer`. Đơn doanh nghiệp (không multi-tenant).
- Diagram chi tiết & DFD: [07_THREAT_MODEL.md](07_THREAT_MODEL.md).

## 4. Attack Surface

| Endpoint | Auth | Ghi chú |
|---|---|---|
| `POST /api/v1/auth/login` / `logout` / `GET me` / `POST change-password` | — / cookie | rate-limit 10/phút/IP |
| `POST /api/v1/sync/push` | cookie | **điểm nóng** — mọi ghi dữ liệu nghiệp vụ; 200 mutation/request, body 8 MB |
| `GET /api/v1/sync/pull`, `GET/POST /api/v1/sync/conflicts…` | cookie | |
| `PUT/GET /api/v1/attachments/:id`, `GET /files/:id/:variant` | cookie | upload ảnh 25 MB |
| `GET/POST/PATCH /api/v1/admin/users…`, `GET /admin/audit`, `GET /admin/webhook-events`, `POST …/replay` | admin | |
| `PUT /api/v1/admin/pos/:id` | admin, lead | |
| `POST /api/v1/webhooks/base-service/po` | shared token (header **hoặc query string**) | public Internet |
| `GET /api/health`, `GET /api/docs` (Swagger UI + JSON) | **không** | lộ cấu trúc API |

Client-side: IndexedDB `vhgqc-u-<userId>`, Cache Storage `vhgqc-files-v1` (dùng chung giữa các user), file backup JSON xuất ra máy.

## 5. Phương pháp kiểm tra

1. **Review mã nguồn thủ công** toàn bộ backend, service worker, core TS; rà XSS cho `legacy/app.js` (một sub-agent đọc độc lập, mọi phát hiện đã được truy vết nguồn dữ liệu).
2. **Kiểm thử động** bằng bộ PoC Vitest (đặt ngoài repo, scratchpad) dùng chính `test/setup.ts` của dự án → `freshApp()` reset DB `vhgqc_test` với dữ liệu demo, gọi API bằng `app.inject` với các role thật. 11 kịch bản, kết quả ở [05_SECURITY_TEST_CASES.md](05_SECURITY_TEST_CASES.md).
3. **SCA:** `npm audit` (toàn workspace và `--omit=dev`).
4. **Secret scan thủ công** các file `.env` (chỉ in độ dài/tiền tố đã che).
5. **Review cấu hình** Docker/Caddy/backup.

Không chạy: OWASP ZAP/DAST qua trình duyệt, Semgrep, Gitleaks, Trivy (chưa cài; không tải công cụ ngoài khi chưa được duyệt).

## 6. Các phát hiện chính (tóm tắt)

### Authentication — tương đối tốt
✅ scrypt N=2^15 + salt, timing-safe compare, dummy-hash chống enumeration theo thời gian; token phiên 256-bit, DB chỉ lưu SHA-256; cookie HttpOnly/SameSite=Lax/Secure (prod); đổi mật khẩu thu hồi mọi phiên; khoá user → phiên cũ trả 401 (đã test).
⚠️ Không khoá theo tài khoản (15 lần sai liên tiếp vẫn đăng nhập được — VULN-09); phiên trượt 30 ngày không có hạn tuyệt đối (VULN-16); chính sách mật khẩu chỉ ≥8 ký tự; không có MFA cho admin; không có luồng quên mật khẩu (admin reset — chấp nhận được).

### Authorization — **yếu nhất**
- Đọc: không kiểm tra scope trước khi trả `serverData` trong conflict (VULN-01).
- Ghi: quy tắc "follower chỉ được sửa `followers`" cho phép **bất kỳ ai** sửa followers trên **bất kỳ** phiếu (VULN-03).
- File: quyền xem ảnh có "đường vòng" qua NCR tham chiếu (VULN-04).
- Thông báo: tạo được thông báo giả tới bất kỳ ai (VULN-06).
- Mass assignment: payload chấp nhận trường tuỳ ý (VULN-20).
- ✅ API admin/role-based đúng (T07); merchandiser không upload được; QC không upload vào bản ghi ngoài scope.

### Frontend
Stored XSS hàng loạt (VULN-02), CSP `script-src 'unsafe-inline'` vô hiệu hoá lớp phòng thủ (VULN-07), dữ liệu & ảnh lưu lại trên thiết bị sau logout (VULN-08), source map được build cho Production (VULN-18).

### Backend/API
SQL dùng tham số hoá; định danh SQL lấy từ whitelist — **không phát hiện SQLi**. Path traversal storage được chặn. Upload ảnh kiểm tra nội dung thật bằng libvips, giới hạn pixel, xoá EXIF/GPS — tốt. Swagger công khai (VULN-14), health lộ driver (VULN-19), token webhook qua query string (VULN-10).

### Database & Infra
App dùng superuser (VULN-05); container thiếu hardening (VULN-12); SeaweedFS mở mọi cổng không xác thực trong mạng nội bộ, identity có quyền Admin (VULN-13); backup không mã hoá, nằm cùng máy (VULN-11); audit log nằm trong cùng DB, app có thể sửa/xoá (VULN-15).

### Dependency
`prisma` (runtime image, dùng cho `migrate deploy`) kéo `deepmerge-ts` HIGH (DoS); các lỗ hổng critical (vitest/tinypool, vite, esbuild) chỉ ở **devDependencies** — không vào image Production (VULN-17).

### Secret
Không có Git → không có rủi ro lịch sử commit, nhưng cũng **không có kiểm soát** thay đổi. `deploy/.env` chứa secret thật (độ dài 32–48, đạt) và **ADMIN_PASSWORD vẫn còn** sau lần khởi tạo; `apps/api/.env` dùng mật khẩu demo mặc định `Ad***5`/`De***5` (trùng giá trị công khai trong `test/setup.ts` và `reset-demo.ts`); `APP_EXTRA_ORIGINS` trỏ tới một tunnel `*.trycloudflare.com` → stack local có thể đã từng public ra Internet (VULN-21).

## 7. Mức độ rủi ro

| Severity | Số lượng | ID |
|---|---|---|
| CRITICAL | 2 | 01, 02 |
| HIGH | 3 | 03, 04, 05 |
| MEDIUM | 8 | 06–13 |
| LOW | 8 | 14–21 |
| INFORMATIONAL | 3 | 22–24 |

## 8. Hạn chế của quá trình audit

- XSS: payload đã được **lưu thành công qua API** (T06) và sink đã được xác nhận trong code, nhưng **chưa thực thi trong trình duyệt thật** (không chạy Playwright/ZAP để tránh thay đổi dữ liệu dev).
- Không có Git history; không quét image container; không truy cập server Production, pg_hba, firewall, TLS thực tế.
- Không kiểm thử thiết bị thật (iOS/Android), không test race-condition tải cao, không DoS.
- Không xác minh pháp lý theo Nghị định 13/2023/NĐ-CP — chỉ nêu rủi ro.
- PoC chạy trên DB test được reset bởi chính test suite; DB dev `vhgqc` **không** bị chạm.

## 9. Kết luận

Ứng dụng **chưa được phép** triển khai Production. Bắt buộc xử lý các mục P0 trong [04_SECURITY_REMEDIATION_PLAN.md](04_SECURITY_REMEDIATION_PLAN.md) (VULN-01…05, 07) và audit lại (Phase 4). Ước tính P0: ~6–9 ngày công.

Theo yêu cầu, **không có mã nguồn nào được sửa**. Chờ anh/chị review và phê duyệt Remediation Plan trước khi sang Phase 3.

---

## Cập nhật sau Phase 3–4 (2026-11-18)

**Kết luận mới: 🟡 CONDITIONAL GO** (trước đó: NO-GO). Toàn bộ 2 lỗi Critical và 4 lỗi High (gồm RA-01 phát hiện khi re-audit) đã được sửa và xác minh bằng PoC gốc, test tự động và E2E chạy dưới CSP Production. Security Score **46 → 77/100**. Điều kiện triển khai và các rủi ro còn mở: xem [09_REAUDIT_REPORT.md](09_REAUDIT_REPORT.md).

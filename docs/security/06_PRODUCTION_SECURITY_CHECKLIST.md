# 06 — Production Security Checklist

Trạng thái hiện tại (2026-11-18): ☐ chưa đạt · ☑ đạt (đã xác minh) · ◻ cần kiểm tra trên server thật.

## A. Bắt buộc (blocker)
- ☐ VULN-01 đã sửa: push không lộ dữ liệu ngoài scope (T01, T02 PASS)
- ☐ VULN-02 đã sửa: không còn sink XSS; e2e payload XSS PASS
- ☐ VULN-03, VULN-04 đã sửa (T03, T04, T11e PASS)
- ☐ DB app user không phải superuser; migration dùng role riêng
- ☐ Toàn bộ secret đã rotate, sinh bằng `openssl rand`; `ADMIN_PASSWORD` đã xoá khỏi `.env` sau seed
- ☐ `NODE_ENV=production`, `SEED_DEMO=false`, không có tài khoản demo (`lead1`, `qc1`… mật khẩu demo) trong DB Production
- ☐ `APP_EXTRA_ORIGINS` rỗng (không còn tunnel trycloudflare)
- ☑ Cookie phiên HttpOnly + SameSite=Lax; ◻ `COOKIE_SECURE=true` trên Production
- ☑ API admin chặn đúng role; user bị khoá mất phiên ngay

## B. Authentication
- ☐ Khoá tạm theo tài khoản; ☐ mật khẩu ≥10–12 ký tự; ☐ MFA cho admin
- ☑ scrypt; ☑ không lưu mật khẩu plain; ☑ token phiên lưu dạng hash
- ☐ Hạn phiên tuyệt đối

## C. Frontend / PWA
- ☐ CSP không còn `script-src 'unsafe-inline'`
- ☐ `sourcemap` không phục vụ public
- ☐ Logout xoá cache ảnh + tuỳ chọn wipe mặc định cho máy dùng chung
- ☑ Service worker không cache `/api/*`
- ☑ HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, frame-ancestors 'none'

## D. API
- ☐ Swagger tắt ở Production; ☐ health tối giản
- ☐ Webhook: HMAC + chống replay, không token query
- ☑ Body limit (1 MB mặc định, 8 MB push, 25 MB upload); ☑ rate-limit toàn cục + login
- ☑ Lỗi 500 không trả stack trace (chỉ requestId)
- ☐ Schema allowlist field cho payload đồng bộ

## E. Database
- ☐ Role tách: owner / app / ro / etl; `REVOKE CREATE ON SCHEMA public FROM PUBLIC`
- ◻ PostgreSQL không publish cổng ra host (compose hiện tại ☑ không publish)
- ◻ `pg_hba` chỉ cho mạng Docker nội bộ, scram-sha-256
- ☐ App user chỉ INSERT vào `audit_logs`

## F. Infrastructure
- ☑ Chỉ proxy publish 80/443; API/DB/S3 chỉ `expose`
- ☑ API chạy non-root (`USER node`)
- ☐ `cap_drop: ALL`, `no-new-privileges`, `read_only`, giới hạn RAM/CPU/pids
- ☐ Tách mạng edge/data (`internal: true`)
- ☐ SeaweedFS: bỏ quyền Admin, bật JWT filer/volume
- ☐ Pin image theo digest; quét Trivy không Critical
- ◻ Firewall host chỉ mở 80/443 (+ SSH giới hạn IP, key-only, không root login)
- ◻ HTTP→HTTPS redirect (Caddy mặc định ☑), chứng chỉ hợp lệ
- ◻ Cập nhật OS tự động; đồng bộ thời gian NTP

## G. Backup & Recovery
- ☐ Backup mã hoá, lưu off-site, retention rõ ràng
- ☐ Restore drill thành công trong 30 ngày gần nhất (lần gần nhất ghi nhận: 2026-11-17 trên máy dev — cần làm lại trên hạ tầng thật)
- ☐ RPO/RTO được thống nhất và đo được
- ☐ Xoá dump plain thừa (`d:\_app_qc_vhg\backups\`, `main/.devdata/backups/`) khỏi máy dev hoặc mã hoá

## H. Logging & Monitoring
- ☑ Redact cookie/authorization trong log; ☐ redact query string (token)
- ☐ Log tập trung, append-only; ☐ cảnh báo đăng nhập thất bại hàng loạt / `forbidden` bất thường
- ☐ Giám sát uptime + dung lượng đĩa + hạn chứng chỉ

## I. Quy trình
- ☐ Git + branch protection + review bắt buộc; ☐ gitleaks pre-commit
- ☐ CI chạy test + `npm audit --omit=dev` + Trivy
- ☐ Người có thẩm quyền ký duyệt Go-live sau re-audit (Phase 4)

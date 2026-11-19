# 08 — Security Scorecard

> Điểm số **không** phải chứng nhận an toàn. Với 2 Critical + 3 High đang mở, kết luận vẫn là **NO-GO** bất kể điểm.

## Phương pháp
- Mỗi nhóm chấm 0–100 dựa trên: kiểm soát có mặt & được xác minh (+), phát hiện mở (− Critical 35, High 20, Medium 10, Low 4, chặn dưới 10), độ bao phủ kiểm thử.
- Tổng = Σ(điểm × trọng số). Trọng số ưu tiên nhóm ảnh hưởng trực tiếp đến dữ liệu.
- Coverage: **Cao** = có test động; **TB** = review code đầy đủ; **Thấp** = chỉ cấu hình/chưa kiểm được.

| Nhóm | Trọng số | Điểm | Bằng chứng chính | Coverage |
|---|---|---|---|---|
| Authentication | 12% | 72 | scrypt, session hash, HttpOnly, revoke khi khoá (T08e PASS); thiếu lockout (09), phiên 30 ngày (16) | Cao |
| Authorization | 18% | 25 | API admin đúng (T07); BOLA (01), followers (03), ảnh (04), notification (06) | Cao |
| Frontend Security | 12% | 25 | ~60 sink XSS (02), CSP unsafe-inline (07), source map (18); headers tốt | TB |
| Backend/API Security | 12% | 65 | không SQLi, path traversal chặn, body/rate limit, lỗi không lộ stack; Swagger/health public (14, 19), mass assignment (20) | Cao |
| Database Security | 8% | 40 | query tham số hoá, FK/constraint, migration additive; superuser (05) | TB |
| Data Protection | 8% | 50 | EXIF/GPS strip, IndexedDB per-user; cache ảnh chung (08), không mã hoá at-rest/backups (11) | TB |
| Dependency Security | 5% | 70 | lockfile + pin version; prisma High (runtime, khó khai thác), dev Critical (17) | TB |
| Infrastructure Security | 8% | 50 | chỉ proxy publish, non-root API, TLS auto; thiếu hardening (12), SeaweedFS (13), secret env (21) | Thấp |
| Logging & Monitoring | 5% | 45 | audit mọi mutation/login, redact cookie; log sửa được, không alert (15), token trong URL log (10) | TB |
| Backup & Recovery | 5% | 50 | script DB + ảnh, checksum, restore drill đã chạy trên dev 2026-11-17; không mã hoá, cùng máy (11) | Thấp |
| Integration Security | 4% | 40 | webhook idempotent, lưu raw event, admin replay; token query, không HMAC/replay (10) | Cao |
| Offline Security | 3% | 45 | phiên offline 7 ngày, re-verify khi online, outbox không mất dữ liệu; cache/logout (08) | TB |

**Tổng có trọng số: ≈ 46/100** (12·72 + 18·25 + 12·25 + 12·65 + 8·40 + 8·50 + 5·70 + 8·50 + 5·45 + 5·50 + 4·40 + 3·45 = 4 634 / 100 ≈ **46**).


## Mục tiêu sau remediation
- Sau P0: dự kiến ~70 (Authorization ~75, Frontend ~55, Database ~75).
- Sau P0+P1: dự kiến ~80; điều kiện GO là **không còn Critical/High mở** và các kiểm soát mục A trong checklist 06 đã xác minh — không phụ thuộc điểm.

---

## Chấm lại sau Phase 4 — 2026-11-18 (commit `b0854de`)

Cùng phương pháp và trọng số như trên. Bằng chứng nằm trong [09_REAUDIT_REPORT.md](09_REAUDIT_REPORT.md).

| Nhóm | Trọng số | Trước | Sau | Bằng chứng / còn thiếu |
|---|---|---|---|---|
| Authentication | 12% | 72 | **85** | Khoá theo tài khoản, phản hồi thống nhất, chính sách mật khẩu (T09). Thiếu MFA, hạn phiên tuyệt đối |
| Authorization | 18% | 25 | **80** | T01–T05, T11 bị chặn; 0 lần chặn nhầm trong E2E. Còn mass assignment (VULN-20) |
| Frontend Security | 12% | 25 | **78** | Escape + whitelist URL ảnh + CSP không `unsafe-inline` cho script + allowlist handler; E2E dưới CSP. Còn style inline, source map |
| Backend/API Security | 12% | 65 | **78** | Swagger/health ẩn ở prod; log che secret. Chưa có schema payload |
| Database Security | 8% | 40 | **80** | `vhgqc_app` không superuser, audit log chỉ ghi thêm (xác minh trên Docker) |
| Data Protection | 8% | 50 | **72** | Dọn cache, xoá dữ liệu máy mặc định, backup mã hoá |
| Dependency Security | 5% | 70 | 70 | Chưa nâng cấp (P2) |
| Infrastructure Security | 8% | 50 | **75** | Hardening container + tách mạng (xác minh). SeaweedFS còn quyền Admin |
| Logging & Monitoring | 5% | 45 | **55** | Che token; chưa có cảnh báo, log chưa tách khỏi DB |
| Backup & Recovery | 5% | 50 | **78** | Mã hoá + kiểm tra toàn vẹn + an toàn khi lỗi (RA-01); chưa diễn tập restore trên hạ tầng thật |
| Integration Security | 4% | 40 | **75** | HMAC tuỳ chọn, bỏ query token; token header còn bật (RA-04) |
| Offline Security | 3% | 45 | **65** | Dọn cache/IndexedDB khi đăng xuất |

**Tổng: 46 → 77/100** (12·85 + 18·80 + 12·78 + 12·78 + 8·80 + 8·72 + 5·70 + 8·75 + 5·55 + 5·78 + 4·75 + 3·65 = 7 658 / 100 ≈ **77**).

Độ bao phủ: các nhóm Authorization, Authentication, Frontend, Integration, Database và Infrastructure đã có kiểm thử động. Server thật, thiết bị thật và DAST vẫn **NOT TESTED**. Như đã nêu ở trên, điểm số không phải chứng nhận an toàn.

## Chấm lại sau P2 — 2026-11-19

Thay đổi so với lần chấm sau Phase 4:

| Nhóm | Sau Phase 4 | Sau P2 | Lý do |
|---|---|---|---|
| Authentication (12%) | 85 | **88** | Hạn phiên tuyệt đối, thu hồi phiên |
| Authorization (18%) | 80 | **86** | Allowlist trường (mass assignment) |
| Frontend (12%) | 78 | **80** | Source map không còn được phục vụ |
| Backend/API (12%) | 78 | **84** | Allowlist trường, IP client không giả mạo được |
| Dependency (5%) | 70 | **80** | Toolchain đã vá, image ghim digest, CI quét (chưa chạy) |
| Logging & Monitoring (5%) | 55 | **70** | Request id, cảnh báo bất thường |
| Các nhóm khác | giữ nguyên | | |

**Tổng: 77 → ≈ 80/100** (12·88 + 18·86 + 12·80 + 12·84 + 8·80 + 8·72 + 5·80 + 8·75 + 5·70 + 5·78 + 4·75 + 3·65 = 8 023 / 100).
Kết luận vẫn là **CONDITIONAL GO**, với cùng các điều kiện như trong [09_REAUDIT_REPORT.md](09_REAUDIT_REPORT.md) mục 6.

## Chấm lại sau P3 — 2026-11-19
Authentication 88 → **94** (MFA bắt buộc cho admin, mã khôi phục, chống dùng lại mã); Backend/API 84 → **87** (rate limit theo phiên); Data Protection 72 → **78** (retention, tài liệu NĐ13); Logging 70 → **72** (audit retention). Các nhóm khác giữ nguyên.
**Tổng ≈ 82/100** (12·94 + 18·86 + 12·80 + 12·87 + 8·80 + 8·78 + 5·80 + 8·75 + 5·72 + 5·78 + 4·75 + 3·65 = 8 189 / 100). Kết luận vẫn là **CONDITIONAL GO**, cùng các điều kiện như trước.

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

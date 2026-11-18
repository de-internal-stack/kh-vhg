# 02 — Test Plan

## Mục tiêu
Xác định ứng dụng có đủ điều kiện triển khai Production không, dựa trên bằng chứng kiểm thử thực tế.

## Môi trường
| Thành phần | Giá trị |
|---|---|
| API | Fastify chạy bằng `tsx` (dev) trên :3000; một instance cấu hình production (`NODE_ENV=production`, `LOGIN_RATE_MAX=10`, `COOKIE_SECURE=true`) trên :3002 |
| Web | `vite preview` :4173 (bản build), proxy `/api`, `/files` → :3000 |
| DB | `vhgqc_qa`: bản sao của DB dev (pg_dump) đã chạy đủ migration. **Không** dùng dữ liệu production. DB dev `vhgqc` chỉ được đọc |
| Storage | FS `.devdata/qa-storage` |
| Trình duyệt | Chromium desktop và Pixel 7 (giả lập) qua Playwright |

## Phạm vi & phương pháp
| Hạng mục | Cách làm | Công cụ |
|---|---|---|
| Unit/Integration | Chạy bộ sẵn có | Vitest (API 40, Web 12) |
| API black-box | 63 kịch bản: auth, CSRF, phạm vi dữ liệu, quy tắc push, idempotency, đồng thời, ảnh, admin, hardening | `tools/qa/api-probe.mjs` |
| E2E / UI | Bộ sẵn có, cộng thêm XSS, responsive 9 kích thước × 2 vai trò, a11y trang đăng nhập, đăng xuất/cách ly dữ liệu | Playwright: `e2e/*.spec.ts`, `e2e/qa-audit.spec.ts` |
| Bảo mật | OWASP: XSS, IDOR, SQLi, CSRF, brute force, headers, upload, path traversal, secrets, dependency | probe, curl, npm audit, rà mã |
| Hiệu năng | 1/10/50/100 VU; dữ liệu demo và 10.000 phiếu + 2.000 NCR; đồng bộ lần đầu; EXPLAIN | `tools/qa/load-test.mjs`, `tools/qa/fullsync.mjs` |
| Phục hồi | Tắt/bật PostgreSQL khi API đang chạy | pg_ctl + curl |
| Triển khai | Rà Dockerfile, compose, Caddy, migration | Rà tài liệu & cấu hình (không dựng lại stack lần này) |

## Ngoài phạm vi / không thực hiện được
- Thiết bị thật iOS/Android, Safari, Firefox: **NOT TESTED** (không có thiết bị/trình duyệt trong môi trường này).
- Dựng lại Docker stack từ đầu và diễn tập backup/restore: **NOT TESTED** lần này (memory dự án ghi đã PASS ngày 2026-11-17; chưa kiểm chứng lại).
- Đúng/sai công thức biểu mẫu: **BLOCKED** do chưa có Expected Result từ khách hàng.
- Webhook với payload Base Service thật: **BLOCKED** do chưa có spec/dữ liệu thật.

## Tiêu chí chấp nhận (đề xuất)
1. Không còn lỗi P0/P1 mở.
2. Mọi quy tắc phân quyền được kiểm tra ở server; không có IDOR.
3. Luồng chính (giao → làm → nộp → duyệt/trả lại → NCR) PASS cả online lẫn offline.
4. Không tràn ngang ở 320–1920 px.
5. Đồng bộ tăng dần p95 < 1 s ở 50 VU; đồng bộ lần đầu (10k bản ghi) < 10 s/thiết bị.
6. API trả lỗi thân thiện, không 500 với input sai.

## Phân loại mức độ
P0 Critical · P1 High · P2 Medium · P3 Low (theo đề bài).

# 06 — Security Report

Kiểm thử trên môi trường dev/QA cục bộ được cấp quyền. Không tác động hệ thống production.

## Tóm tắt
| Mức | Số lỗi | ID |
|---|---|---|
| Critical (P0) | 1 | BUG-01 Stored XSS (đã khai thác thành công trên trình duyệt) |
| High (P1) | 1 | BUG-02 IDOR ảnh qua NCR |
| Medium (P2) | 2 | BUG-03 tạo lại NCR đã xoá, BUG-04 secret webhook trong log |
| Low (P3) | 4 | BUG-06 idempotency không gắn user, BUG-09 Swagger public, BUG-10 dependency, BUG-11 brute force |

## Đối chiếu OWASP
| Hạng mục | Kết quả | Ghi chú / bằng chứng |
|---|---|---|
| A01 Broken Access Control / BOLA | **FAIL một phần** | Quy tắc push chặt (17 case PASS). Lỗ hổng: BUG-02 (ảnh), BUG-03 |
| A02 Cryptographic failures | PASS | scrypt N=2^15, token phiên 256-bit chỉ lưu SHA-256, cookie HttpOnly + Secure (prod) + SameSite=Lax |
| A03 Injection — SQL | PASS | Định danh SQL theo whitelist, tham số hoá `$n`; `id`/`cursor` độc hại → 400 |
| A03 Injection — XSS | **FAIL (P0)** | BUG-01. `esc()` có nhưng ~151 chỗ không dùng; CSP `'unsafe-inline'` |
| A04 Insecure design | Lưu ý | Công thức biểu mẫu chỉ tính ở client; server tin số liệu client gửi lên |
| A05 Misconfiguration | Lưu ý | Swagger public (BUG-09); `TRUST_PROXY=true` (BUG-11). Headers: helmet + Caddy (HSTS, nosniff, XFO DENY, CSP, Referrer-Policy) PASS |
| A06 Vulnerable components | FAIL (P3) | 3 high trong Prisma CLI, không nằm trên đường xử lý request |
| A07 Auth failures | PASS + lưu ý | Thông báo lỗi chung, chống dò user bằng thời gian (`burnTime`), rate-limit 10/phút/IP, khoá user thì phiên bị thu hồi ngay, đổi mật khẩu thì thu hồi phiên khác. Thiếu khoá theo tài khoản |
| A08 Integrity | PASS | Checksum ảnh SHA-256; webhook so token bằng `timingSafeEqual` |
| A09 Logging | FAIL (P2) | Token webhook ở query bị log (BUG-04). Cookie/Authorization đã được redact |
| A10 SSRF | N/A | Không có chức năng gọi URL do người dùng nhập |
| CSRF | PASS | Bắt buộc header `X-Requested-With`, kiểm Origin ở production (403), SameSite=Lax |
| Upload | PASS | Kiểm magic bytes bằng sharp, giới hạn pixel/dung lượng, re-encode, xoá EXIF/GPS, lưu theo key UUID |
| Path traversal | PASS | `entityId` regex, `/files/:id` chỉ nhận UUID |
| Secrets | PASS | `.env` nằm trong `.gitignore`; compose lấy secret từ biến môi trường; không có secret hard-code trong `src/` (chỉ mật khẩu demo mặc định trong `e2e/helpers.ts`) |
| Sensitive data exposure | PASS | API user không trả hash; pull users chỉ trả name/role/initials/color/org |
| Rate limiting | PASS | Toàn cục 600/phút/IP, login 10, đổi mật khẩu 5, upload 240, webhook 300 |
| DB permissions | Lưu ý | Compose dùng user `vhgqc` (owner DB) cho cả runtime lẫn migrate. Nên tách user runtime ít quyền hơn |

## Bằng chứng chính
- XSS: `evidence/xss-ncr-list-lead.png`, `e2e-full.log` (QA-UI-XSS-01: `Received: 3`).
- IDOR ảnh: `api-probe.json` → `QA-ATT-06` "GET ảnh của QC1 bởi QC2 → 200".
- Cấu hình prod: 13 lần login sai `401×8, 429×5`; thêm XFF giả → 401; Origin lạ → 403; `Set-Cookie: …HttpOnly; Secure; SameSite=Lax`; `/api/docs/json` 200.
- `evidence/npm-audit.txt`.

## Khuyến nghị ưu tiên
1. Sửa BUG-01 toàn diện, kèm test tự động chặn tái phát. Đây là điều kiện bắt buộc trước khi go-live.
2. Sửa BUG-02 và BUG-03 ở `rules.ts`/`attachments/routes.ts`, kèm test API.
3. Bỏ `?token=` hoặc redact query; xoay vòng secret webhook.
4. Tắt Swagger ở production; giới hạn đăng nhập theo username; `TRUST_PROXY` = IP Caddy.

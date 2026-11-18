# Bảo mật

| Chủ đề | Biện pháp | Vị trí |
|---|---|---|
| Mật khẩu | scrypt (N=2^15, r=8, p=1, salt 16 B), so sánh hằng thời gian, giả lập thời gian khi user không tồn tại; tối thiểu 8 ký tự | `auth/password.ts` |
| Phiên | Token 256 bit, cookie HttpOnly/Secure/SameSite=Lax; DB chỉ lưu SHA-256; hết hạn trượt 30 ngày; thu hồi khi logout/đổi mật khẩu/đổi vai trò/khoá | `auth/session.ts` |
| Brute force | Rate limit đăng nhập 10/phút/IP (`LOGIN_RATE_MAX`), toàn cục 600/phút | `app.ts` |
| CSRF | SameSite + header bắt buộc `X-Requested-With: vhg-qc` + kiểm `Origin` (production); không bật CORS | `app.ts` |
| Phân quyền | Mọi mutation kiểm tra vai trò, quyền sở hữu, trường được sửa, máy trạng thái; pull lọc theo phạm vi; file kiểm quyền qua bản ghi sở hữu | `sync/rules.ts`, `sync/pull.ts`, `attachments/access.ts` |
| IDOR | Biết UUID ảnh/mã phiếu không đủ; file ngoài quyền trả 404 | test `enforces record-level access` |
| SQL injection | Prisma + truy vấn tham số; tên bảng/cột chỉ từ whitelist | `sync/collections.ts` |
| XSS | UI escape dữ liệu bằng `esc()`; CSP chặn script ngoài, `object-src 'none'`, `frame-ancestors 'none'` | `deploy/Caddyfile` |
| Upload | Kiểm nội dung bằng libvips, chặn SVG/executable/file giả, giới hạn MB & megapixel, bỏ EXIF/GPS, key do hệ thống sinh, `nosniff` | `attachments/*` |
| SSRF | Không có chức năng tải ảnh từ URL (không cần cho nghiệp vụ) → không có bề mặt SSRF | — |
| Secrets | Chỉ qua biến môi trường (`.env` không commit; `.env.example`); không có mật khẩu mặc định trong production; log redact cookie/authorization | `config.ts`, `app.ts` |
| Mạng | Chỉ Caddy mở 80/443; PostgreSQL, S3, API không publish ra ngoài | `deploy/docker-compose.yml` |
| Headers | HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy (chỉ camera) | `deploy/Caddyfile` |
| Dữ liệu trên thiết bị | Tách DB theo user; cảnh báo khi đăng xuất còn dữ liệu; tuỳ chọn xoá dữ liệu khỏi máy dùng chung; file sao lưu được cảnh báo là dữ liệu nội bộ | `ui/logout.ts`, `ui/backup.ts` |
| Audit | Đăng nhập (thành công/thất bại), mọi thay đổi nghiệp vụ, từ chối, upload, xử lý xung đột, quản trị tài khoản | `audit_logs` |

## Rủi ro còn lại
- **SEC-03 CSP `unsafe-inline`** cho script: UI prototype dùng `onclick` inline. Giảm thiểu: escape dữ liệu, CSP còn lại chặt. Khắc phục: chuyển sang event delegation theo lộ trình refactor.
- **Dữ liệu offline không mã hoá** trong IndexedDB (giới hạn nền tảng web). Giảm thiểu: khoá màn hình thiết bị, xoá dữ liệu khi đăng xuất trên máy dùng chung.
- Quét malware cho ảnh: chưa làm (chỉ nhận ảnh raster đã giải mã/mã hoá lại bằng libvips nên rủi ro thấp).
- `npm audit --omit=dev`: còn 1 cảnh báo (deepmerge-ts < 8 trong bộ đọc cấu hình của Prisma CLI 6 — chỉ xử lý file cấu hình của chính dự án, không nhận dữ liệu từ người dùng → không khai thác được). Hết khi nâng Prisma 7 (thay đổi lớn, chưa làm).

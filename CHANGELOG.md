# Changelog

## 1.0.0 — 2026-11-17
Chuyển prototype `vhg-qc.html` thành ứng dụng có backend, offline-first.

### Thêm
- Backend Fastify + PostgreSQL (Prisma): auth phiên HttpOnly, phân quyền server, sync push/pull idempotent có version và xung đột theo trường, audit log, OpenAPI.
- Lưu ảnh: upload idempotent, kiểm nội dung, bỏ EXIF/GPS, thumbnail, Object Storage (S3/fs), phát file có kiểm quyền, GC ảnh mồ côi.
- Client: IndexedDB theo từng tài khoản, autosave, sync engine (outbox, retry/backoff, Web Locks), hàng đợi ảnh, xử lý xung đột, chip + bảng đồng bộ, xuất/khôi phục dữ liệu chưa đồng bộ.
- Ảnh: camera hoặc thư viện, nhiều ảnh, kéo thả, dán, nén/xoay đúng, chất lượng cao cho chứng từ, ghi chú, thay ảnh, zoom.
- PWA: service worker precache có version, mở offline, cập nhật không mất dữ liệu.
- Quản trị tài khoản; Docker Compose (Caddy HTTPS, PostgreSQL, SeaweedFS); backup/restore DB + ảnh.
- Test: 29 API integration, 12 client unit, 9 E2E.

### Thêm (bổ sung)
- Webhook nhận PO từ Base Service: token bí mật, lưu nguyên văn mọi lần gửi, ánh xạ nhiều định dạng, chống trùng, xử lý lại (docs/WEBHOOK_BASE_SERVICE.md).

### Thêm (bổ sung)
- Webhook nhận PO từ Base Service: token bí mật, lưu nguyên văn mọi lần gửi, ánh xạ nhiều định dạng, chống trùng, xử lý lại (docs/WEBHOOK_BASE_SERVICE.md).

### Thay đổi
- Đối chiếu tự động chức năng từng vai trò với prototype (tools/role-parity.mjs); sửa chip "Đã đồng bộ" trước lần sync đầu; ảnh dùng lại trong NCR xem được theo quyền NCR.
- Đăng nhập chọn vai trò → tài khoản + mật khẩu. Mã phiếu theo thời gian → mã ngẫu nhiên chống trùng.
- Dữ liệu demo/hardcode (USERS, POS, PO lines, NCR/CAPA mẫu) chuyển thành seed tuỳ chọn.
- Chip trạng thái đồng bộ luôn hiển thị trên điện thoại.

### Bỏ
- Nút "Reset demo data", nút "EN" không có chức năng, Google Fonts.

# Feature checklist

Trạng thái: TODO · IN_PROGRESS · IMPLEMENTED (đã code, chưa test tự động) · TESTED (có test tự động pass) · BLOCKED.
"TESTED" = test trên Chromium desktop/viewport mô phỏng; **chưa** test thiết bị thật (xem TEST_REPORT).

## Nghiệp vụ (giữ từ prototype)
| Chức năng | Trạng thái | Ghi chú |
|---|---|---|
| Tổng quan theo vai trò, PO, tiến độ PO, nhân sự QC, danh mục | IMPLEMENTED | UI prototype, dữ liệu từ server |
| Tạo & giao phiếu (Lead) | TESTED | E2E workflow |
| Làm phiếu 8 loại (PLY, WW, DIR, PIG, FIN, LCR, UVC, PHL), biểu mẫu BM-VHGLF-02 | IMPLEMENTED | Logic form của prototype, lưu/đồng bộ qua store |
| Nộp phiếu / duyệt / trả lại / duyệt ngoại lệ | TESTED | E2E + API rules |
| Giao lại, người theo dõi, lịch sử, thông báo | IMPLEMENTED | Server kiểm quyền (API test) |
| NCR, CAPA | TESTED (quyền, xung đột) | |
| Đóng container | IMPLEMENTED | |
| In báo cáo (cửa sổ in / PDF) | IMPLEMENTED | Ảnh chỉ có trên máy có thể không hiện khi in offline |
| Tìm kiếm, bộ lọc | IMPLEMENTED | Chạy trên dữ liệu local (offline được) |
| Xuất Excel/Word theo mẫu KH | TODO | Không có trong prototype hiện tại (`vhg-qc.html`); có trong yêu cầu cũ |
| Tích hợp nguồn PO (Base Service) | TESTED (webhook nhận PO; ánh xạ trường sẽ chỉnh khi có dữ liệu thật) |
| Web Push | TODO | Chỉ có trong yêu cầu cũ; thông báo trong app vẫn hoạt động qua đồng bộ |
| Song ngữ Việt/Anh | TODO | Prototype chỉ tiếng Việt (nút EN giả đã bỏ) |

## Nền tảng
| Chức năng | Trạng thái |
|---|---|
| Backend REST `/api/v1` + OpenAPI | TESTED |
| PostgreSQL schema, FK, CHECK, index, migration | TESTED |
| Đăng nhập/đăng xuất, phiên HttpOnly, rate limit, CSRF | TESTED |
| Phân quyền chức năng + dữ liệu tại server | TESTED |
| Quản lý tài khoản/vai trò (Admin) | TESTED (API), IMPLEMENTED (UI) |
| Audit log | TESTED |
| Upload ảnh: camera/thư viện, nhiều ảnh, kéo thả, dán | TESTED (chọn file desktop), IMPLEMENTED (kéo thả/dán/camera thật) |
| Nén, xoay EXIF, thumbnail, bỏ metadata | TESTED |
| Ghi chú ảnh, thay ảnh, xoá ảnh, xem toàn màn hình, zoom | TESTED (ghi chú, xoá), IMPLEMENTED (thay, zoom) |
| Object storage (abstraction s3/fs), private, kiểm quyền từng file | TESTED (fs + S3/SeaweedFS) |
| GC ảnh mồ côi | IMPLEMENTED (đánh dấu: TESTED) |
| IndexedDB local-first, autosave nháp | TESTED |
| Sync queue bền vững, push/pull, cursor, tombstone, idempotency, retry/backoff | TESTED |
| Upload queue, retry, chống trùng | TESTED |
| Conflict: phát hiện, merge theo trường, UI xử lý | TESTED |
| Nhiều tab (Web Locks, BroadcastChannel) | IMPLEMENTED |
| Giao diện đồng bộ (chip + bảng chi tiết) | TESTED |
| Quản lý dung lượng, persist, giải phóng ảnh đã lên server | IMPLEMENTED |
| Xuất/khôi phục dữ liệu chưa đồng bộ | IMPLEMENTED |
| Phiên offline giới hạn ngày, kiểm tra lại quyền khi online | TESTED (API) / IMPLEMENTED (client) |
| PWA: manifest, SW, mở offline, cập nhật an toàn | TESTED (mở offline) / IMPLEMENTED (cập nhật) |
| Responsive 320–768 px | TESTED (không tràn ngang) |
| Docker Compose, Caddy HTTPS, healthcheck | TESTED (Docker Desktop local) |
| Backup/restore DB + ảnh | TESTED (diễn tập xoá sạch + khôi phục) |

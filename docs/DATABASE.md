# Cơ sở dữ liệu (PostgreSQL 16)

Schema: `apps/api/prisma/schema.prisma` · Migration: `apps/api/prisma/migrations/`.

## Bảng

| Bảng | Nội dung | Ghi chú |
|---|---|---|
| `users` | Tài khoản, vai trò (`admin/lead/qc/mer`), hash mật khẩu, `auth_version` | `auth_version` tăng khi đổi vai trò/khoá → thiết bị resync |
| `sessions` | Phiên đăng nhập (chỉ lưu SHA-256 token) | Thu hồi khi đăng xuất/đổi mật khẩu/đổi vai trò |
| `purchase_orders`, `po_lines` | PO và dòng PO (master data) | FK cascade lines; `UNIQUE(po_id,no)`; `qty >= 0` |
| `inspections` | Phiếu kiểm tra | Cột: type, po_id (FK), assigned_to (FK), created_by, status (CHECK), due/submitted/approved_at, followers[], po_ids[] + `payload` JSONB |
| `ncrs`, `capas`, `container_loads`, `ship_exceptions` | NCR, CAPA, lệnh đóng container, ngoại lệ giao hàng | CHECK trạng thái/mức độ NCR |
| `notifications` | Thông báo (FK người nhận) | Chỉ người nhận thấy |
| `attachments` | Metadata ảnh: entity_type/entity_id, object_key, thumbnail_key, mime, size, width, height, checksum SHA-256, caption, uploaded_by, upload_status, unreferenced_at, deleted_at | Ảnh thực tế ở Object Storage — **không** lưu base64 trong DB |
| `processed_mutations` | Kết quả từng `mutationId` (idempotency) | Có thể dọn bản ghi > 90 ngày |
| `sync_conflicts` | Xung đột: bản client, bản server, trường xung đột, cách xử lý | |
| `audit_logs` | Ai, lúc nào, làm gì, bản ghi nào, IP | |

### Vì sao có `payload` JSONB
Mỗi loại phiếu (PLY, WW, DIR, PIG, FIN, LCR, UVC, PHL) có biểu mẫu khác nhau (bảng đo, KL, ΔE, công đoạn, lỗi…). Phần **cấu trúc dùng để truy vấn/phân quyền** là cột có kiểu + ràng buộc; phần **nội dung biểu mẫu** nằm trong `payload`. Không có bảng JSON chung cho mọi nghiệp vụ: mỗi loại thực thể có bảng riêng.

### Cột đồng bộ (mọi bảng nghiệp vụ)
- `version` — tăng mỗi lần ghi (optimistic concurrency).
- `seq` — `nextval('change_seq')`, con trỏ đồng bộ toàn cục (đã có index).
- `field_versions` — `{trường: version lần đổi gần nhất}` để merge theo trường.
- `deleted_at` — tombstone (xoá mềm) để thiết bị offline biết bản ghi đã bị xoá.
- `updated_by`, `created_at`, `updated_at` — timestamp server, kiểu `timestamptz` (UTC).

## Thời gian
- Lưu UTC (`timestamptz`), hiển thị theo giờ trình duyệt (Việt Nam: Asia/Ho_Chi_Minh).
- Ngày nghiệp vụ (`etd`) là kiểu `date`, không có giờ. `dueDate` của phiếu giữ nguyên như prototype (ISO string trong payload, cột `due_date` timestamptz).
- `approvedAt` do **server** đóng dấu (không tin đồng hồ máy khách).

## Migration an toàn
- Migration chỉ bổ sung (additive). Không DROP/ALTER kiểu cột chứa dữ liệu mà không có bước chuyển đổi.
- Trước khi áp dụng lên hệ thống đang chạy: chạy `deploy/scripts/backup.sh`, rồi deploy (API tự chạy `prisma migrate deploy` khi khởi động).
- Thay đổi schema IndexedDB phía client: thêm `this.version(n+1)` với hàm upgrade trong `localdb.ts`; không xoá store chứa dữ liệu.

## Dữ liệu cũ của prototype
Prototype lưu dữ liệu demo trong `localStorage['vhg-qc-web-v1']` của từng trình duyệt. Ứng dụng mới **không đọc và không xoá** key này. Bộ dữ liệu demo được trích xuất chính xác từ prototype (`apps/api/prisma/seed-data/demo.json`, bằng `src/scripts/extract-prototype-demo.mjs`) và chỉ nạp khi `SEED_DEMO=true`.

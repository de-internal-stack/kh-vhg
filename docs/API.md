# API v1

Tài liệu tương tác (OpenAPI/Swagger): `https://<domain>/api/docs`, JSON: `/api/docs/json`.

## Quy ước
- Xác thực: cookie `vhg_sid` (HttpOnly, Secure, SameSite=Lax).
- Mọi request ghi (`POST/PUT/PATCH/DELETE`) phải có header `X-Requested-With: vhg-qc` (chống CSRF); production kiểm thêm `Origin`.
- Lỗi thống nhất: `{"error": {"code": "...", "message": "thông báo tiếng Việt", "details"?: ...}}`.
  Mã HTTP: 400 dữ liệu sai · 401 chưa đăng nhập · 403 không có quyền · 404 không thấy (cũng dùng cho file không có quyền) · 409 xung đột/chưa sẵn sàng · 413 quá lớn · 422 ảnh không hợp lệ · 429 quá nhiều yêu cầu · 5xx lỗi server.

## Endpoint

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/health` | công khai | Trạng thái DB + storage |
| POST | `/api/v1/auth/login` | công khai (rate limit) | `{username,password}` → đặt cookie, trả user |
| POST | `/api/v1/auth/logout` | đã đăng nhập | Thu hồi phiên |
| GET | `/api/v1/auth/me` | đã đăng nhập | Kiểm tra phiên + vai trò hiện tại |
| POST | `/api/v1/auth/change-password` | đã đăng nhập | `{current,next}` |
| POST | `/api/v1/sync/push` | đã đăng nhập | Đẩy tối đa 200 mutation (xem dưới) |
| GET | `/api/v1/sync/pull?cursor=&limit=` | đã đăng nhập | Thay đổi sau cursor trong phạm vi của user |
| GET | `/api/v1/sync/conflicts` | đã đăng nhập | Xung đột chưa xử lý (Lead/Admin thấy tất cả) |
| POST | `/api/v1/sync/conflicts/:id/resolve` | chủ xung đột/Lead/Admin | Ghi nhận cách xử lý |
| PUT | `/api/v1/attachments/:uuid` | không phải Merchandiser + quyền xem bản ghi | multipart: `file, entityType, entityId, checksum(sha256), caption?` — idempotent |
| GET | `/api/v1/attachments/:uuid` | quyền xem bản ghi | Metadata + trạng thái |
| GET | `/files/:uuid/full\|thumb` | quyền xem bản ghi | Stream ảnh (cache private, immutable) |
| GET/POST | `/api/v1/admin/users` | Admin | Danh sách / tạo tài khoản |
| PATCH | `/api/v1/admin/users/:id` | Admin | Đổi tên, vai trò, khoá, đặt lại mật khẩu |
| PUT | `/api/v1/admin/pos/:id` | Admin/Lead | Tạo/cập nhật PO + dòng PO (điểm tích hợp nguồn PO) |
| GET | `/api/v1/admin/audit` | Admin | Tra cứu audit log |
| POST | `/api/v1/webhooks/base-service/po` | token webhook | Base Service đẩy PO (xem WEBHOOK_BASE_SERVICE.md) |
| GET | `/api/v1/admin/webhook-events` | Admin | Các lần webhook gửi tới (dữ liệu gốc) |
| POST | `/api/v1/admin/webhook-events/:id/replay` | Admin | Xử lý lại một lần gửi |

## Push
```json
{ "mutations": [ {
  "mutationId": "uuid v4 (khoá idempotency)",
  "collection": "inspections|ncrs|capas|loads|notifications|shipExceptions",
  "id": "INS-261117-7K3QD2XM", "op": "upsert|delete",
  "baseVersion": 3, "fields": ["status","checklistItems"], "data": { ... }
} ] }
```
Kết quả từng mutation (đúng thứ tự):
- `applied` `{version, data}` — `data` là bản đã merge trên server.
- `conflict` `{conflictId, fields, serverVersion, serverData, serverDeleted}`.
- `rejected` `{code: forbidden|invalid, message}` — lỗi nghiệp vụ/quyền, client không tự thử lại.

## Pull
`{changes:[{collection,id,version,seq,deleted,data}], cursor, hasMore, scopeKey, serverTime}`. Bao gồm `users` (thông tin công khai) và `pos` (kèm `lines`). `scopeKey` đổi khi phạm vi nhìn thấy của user đổi → client resync toàn bộ và dọn bản ghi ngoài phạm vi.

## Nguồn PO (Base Service)
Base Service đẩy PO qua webhook — xem `WEBHOOK_BASE_SERVICE.md`. Vẫn có thể nhập tay qua `PUT /api/v1/admin/pos/:id`.

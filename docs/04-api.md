# Hợp đồng API

- Địa chỉ gốc `/api`, dữ liệu JSON, giờ theo ISO 8601 UTC.
- Đăng nhập bằng cookie phiên `vhg_sid`. Mọi yêu cầu khác GET phải có header `x-vhg: 1`.
- Lỗi trả `{ "error": "…" }` với mã: 400 dữ liệu sai · 401 hết phiên · 403 không có quyền · 404 không có hoặc ngoài phạm vi · 409 xung đột · 415 không phải ảnh · 429 quá nhiều lần.
- Cột **Quyền** là quyền tối thiểu; "phạm vi" nghĩa là chỉ thấy dữ liệu mình được xem.

## Đồng bộ phiếu

`POST /sync` (quyền `inspection.perform`)

```jsonc
{ "opId": "uuid do thiết bị sinh", "inspectionId": "uuid", "type": "save | submit", "baseRev": 3, "data": { } }
```

| `status` trong kết quả | Ý nghĩa |
|---|---|
| `ok` | Đã ghi; kèm `rev` mới, `result`, `inspectionStatus` |
| `conflict` | `baseRev` cũ; kèm `serverData`, `rev`, `updatedAt` |
| `invalid` | Nộp phiếu còn lỗi; kèm `issues` |
| `missing_media` | Còn ảnh chưa tải lên; kèm danh sách `missing` |

Gửi lại cùng `opId` và cùng nội dung trả đúng kết quả cũ kèm `replay: true`, không ghi lần hai. Cùng `opId` khác nội dung trả 409.

Ảnh: `PUT /attachments/{uuid}?inspection=…&sha256=…` (hoặc `ncr=…`), thân là tệp ảnh. Tải ảnh trước, đồng bộ phiếu sau. Gửi lại cùng ảnh là an toàn.

## Danh sách endpoint

| Nhóm | Endpoint | Quyền |
|---|---|---|
| Phiên | `POST /login`, `POST /logout`, `GET /me`, `POST /me/password` | |
| Tài khoản | `GET, POST /users`, `PATCH /users/:id` | `admin.users` |
| Cài đặt | `GET /settings` · `PUT /settings` | đăng nhập · `admin.settings` |
| PO | `GET /pos`, `GET /pos/:id` | phạm vi |
| | `POST /pos`, `PUT /pos/:id` | `po.manage` |
| | `PUT /pos/:id/followers` | `inspection.assign` |
| | `POST /pos/:id/ship-exception` | `ship.exception` |
| Danh mục | `GET /factories`, `/products`, `/catalogs` | đăng nhập |
| | `POST, PUT /factories`, `/products`; `PUT, DELETE /catalogs/:code` | `catalog.manage` |
| Mẫu phiếu | `GET /templates`, `GET /templates/:id`, `GET /template-versions/:id` | thiết kế, duyệt hoặc giao phiếu |
| | `POST /templates`, `PATCH /templates/:id`, `POST /templates/:id/draft` | `template.design` |
| | `PUT, DELETE /template-versions/:id`, `POST …/submit`, `POST …/withdraw` | `template.design` |
| | `POST …/approve`, `…/reject`, `…/archive` | `template.approve` |
| | `POST /templates/validate`, `POST /templates/test`, `GET /template-versions/:id/export` | thiết kế hoặc duyệt |
| Báo cáo | `GET, POST /templates/:id/reports`, `PATCH /reports/:id`, `POST /reports/:id/draft`, `GET, PUT /report-versions/:id` | `template.design` |
| | `POST /report-versions/:id/publish` | `template.approve` |
| | `POST /reports/preview-pdf` | thiết kế hoặc duyệt |
| Phiếu | `GET /inspections`, `GET /inspections/:id`, `GET /inspections/:id/verify` | phạm vi |
| | `POST /inspections`, `POST …/reassign`, `POST …/cancel`, `PUT …/followers` | `inspection.assign` |
| | `POST …/approve`, `POST …/return` | người duyệt của cấp hiện tại |
| | `GET …/report?format=html\|pdf\|xlsx&report=` | `report.export` |
| | `POST …/ncr` | `ncr.create` |
| Chất lượng | `GET /ncrs`, `GET /ncrs/:id` · `POST /ncrs` · `PATCH /ncrs/:id` | phạm vi · `ncr.create` · `ncr.manage` |
| | `GET /capas` · `POST /capas`, `POST /capas/:id/close` | phạm vi · `capa.manage` |
| Tổng hợp | `GET /people`, `/dashboard`, `/counts`, `/photos`, `/search`, `/notifications`, `POST /notifications/read` | phạm vi |
| | `GET /stats` · `GET /audit` | `stats.view` · `audit.view` |

`PUT` lên phiên bản mẫu hoặc báo cáo cần gửi `rev` đang có; sai `rev` trả 409 để không ghi đè bản của người khác.

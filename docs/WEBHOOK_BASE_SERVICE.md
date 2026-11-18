# Webhook nhận PO từ Base Service

## Địa chỉ
```
POST https://<tên-miền-VHG-QC>/api/v1/webhooks/base-service/po
```

## Xác thực

**Khuyến nghị — chữ ký HMAC (chống giả mạo & phát lại):**

| Header | Giá trị |
|---|---|
| `X-Webhook-Timestamp` | Unix time (giây) lúc gửi; lệch quá ±5 phút → `401` |
| `X-Webhook-Signature` | `sha256=` + hex(HMAC-SHA256(secret, `<timestamp>.<body thô>`)) |

```bash
TS=$(date +%s); BODY='{"po_number":"56191"}'
SIG=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
curl -X POST https://<tên-miền>/api/v1/webhooks/base-service/po -H "Content-Type: application/json"   -H "X-Webhook-Timestamp: $TS" -H "X-Webhook-Signature: sha256=$SIG" --data "$BODY"
```

**Tạm thời — token cố định** (khi bên gửi chưa ký được): `X-Webhook-Token: <secret>` hoặc `Authorization: Bearer <secret>`.
Khi Base Service đã ký HMAC, đặt `BASE_WEBHOOK_REQUIRE_SIGNATURE=true` để tắt cách này.

**Không còn hỗ trợ** `?token=` trên URL (URL bị ghi vào log proxy/ứng dụng → lộ secret).

Secret (`BASE_WEBHOOK_SECRET`, tối thiểu 24 ký tự, sinh bằng `openssl rand -hex 24`) do quản trị VHG QC cấp riêng qua kênh bảo mật. Sai/thiếu → `401`.
Mỗi lần gửi nên có `X-Event-Id` duy nhất: gửi lại cùng event là no-op.

## Dữ liệu
`Content-Type: application/json` (cũng nhận `application/x-www-form-urlencoded`). Gửi **1 PO**, **mảng PO**, hoặc bọc trong `data`/`pos`/`orders`.

```json
{
  "po_number": "56191",
  "product": "Plywood 1/2\" · 2 side UV clear · Birch D+",
  "supplier": "WOODAXIS Cambodia",
  "customer": "VHG Living Furniture",
  "etd": "2026-11-15",
  "items": [
    { "sku": "PLY-BIRCH-D+ 2440x1220x12", "description": "Plywood Panel – Veneer Birch D+", "quantity": 1050, "uom": "sheet" }
  ]
}
```

| Thông tin | Tên trường được nhận (không phân biệt hoa/thường, `_`) |
|---|---|
| Số PO (bắt buộc) | `po_number`, `poNumber`, `po_no`, `po`, `po_id`, `po_code`, `order_number`, `number`, `code`, `id` — số thuần (`56191`) được đổi thành `PO-56191` |
| Sản phẩm | `product`, `product_name`, `description`, `title`, `name` |
| Nhà máy | `factory`, `supplier`, `vendor`, `manufacturer` |
| Khách hàng | `buyer`, `customer`, `client` |
| Ngày xuất (ETD) | `etd`, `ship_date`, `delivery_date`, `due_date` — `YYYY-MM-DD`, `dd/mm/yyyy` hoặc epoch |
| Dòng PO | `lines`, `items`, `line_items`, `products`, `details` — mỗi dòng: mã (`code`/`sku`/`item_code`), tên (`name`/`description`), số lượng (`qty`/`quantity`), đơn vị (`unit`/`uom`, mặc định `pcs`) |

## Quy tắc xử lý
- PO chưa có → tạo mới; đã có → cập nhật. Trường không gửi thì **giữ nguyên** (gửi thiếu `items` không xoá dòng PO cũ). Gửi `items` thì thay toàn bộ danh sách dòng.
- Gửi lại cùng sự kiện (cùng `X-Event-Id`, hoặc cùng nội dung) → không xử lý lại, trả `duplicate: true`.
- Mọi lần gửi đều được **lưu nguyên văn** (bảng `webhook_events`) để đối soát.
- PO mới xuất hiện trên app sau lần đồng bộ kế tiếp của người dùng (≤ 1 phút khi app đang mở).

## Phản hồi
| HTTP | Ý nghĩa |
|---|---|
| `200` `{"ok":true,"status":"processed","pos":["PO-56191"]}` | Đã tạo/cập nhật |
| `200` `status:"partial"` + `problems` | Có PO xử lý được, một số mục bị bỏ qua |
| `202` `status:"ignored"` | Đã lưu nhưng không nhận ra số PO — VHG QC sẽ xem dữ liệu và chỉnh ánh xạ |
| `401` | Sai token |
| `413` | Quá 5 MB |
| `429` | Quá 300 lần/phút |
| `500` | Lỗi xử lý (dữ liệu đã lưu) — **gửi lại** sau |
| `503` | Webhook chưa bật |

Base Service nên thử lại khi nhận `5xx` hoặc lỗi mạng (an toàn vì chống trùng).

## Thử nhanh
```bash
curl -X POST https://<tên-miền>/api/v1/webhooks/base-service/po \
  -H "X-Webhook-Token: <token>" -H "Content-Type: application/json" \
  -d '{"po_number":"59001","product":"Test","supplier":"X","customer":"Y","items":[{"sku":"A","description":"Item A","quantity":10}]}'
```

## Quản trị (Admin VHG QC)
- Xem các lần gửi gần nhất (kèm dữ liệu gốc): `GET /api/v1/admin/webhook-events`
- Xử lý lại một lần gửi sau khi chỉnh ánh xạ: `POST /api/v1/admin/webhook-events/<id>/replay`
- Đổi token: sửa `BASE_WEBHOOK_SECRET` trong `deploy/.env`, chạy lại `docker compose up -d`, báo token mới cho Base Service.

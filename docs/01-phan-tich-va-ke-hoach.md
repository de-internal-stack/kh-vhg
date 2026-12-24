# VHG QC – Phân tích mockup và kế hoạch triển khai

Nguồn: `vhg-qc.html` (mockup, dữ liệu trong localStorage). Sơ đồ kiến trúc không có trong thư mục dự án; bản đối chiếu là `flow.jpg` tìm thấy ở `D:\_app_qc_vhg`.

## 1. Nghiệp vụ giữ lại

| Nghiệp vụ trong mockup | Cách hiện thực |
|---|---|
| 4 vai trò, một giao diện chung, khác phạm vi dữ liệu | Quyền + phạm vi kiểm tra ở API |
| QC chỉ sửa phiếu được giao; Lead chỉ sửa phiếu mình tạo; người theo dõi chỉ xem | `canEdit()` ở backend |
| Giao phiếu theo PO, một phiếu gắn nhiều PO, giao lại phải có lý do | `inspections`, `inspection_pos` |
| Vòng đời: chờ bắt đầu → nháp → chờ duyệt → đã duyệt / trả lại (kèm lý do) | Workflow Engine |
| Phiếu còn NCR mở: chỉ duyệt được theo dạng "duyệt ngoại lệ" | Cấu hình `requireExceptionIfOpenNcr` |
| Còn NCR mở thì PO bị chặn xuất hàng; Lead duyệt ngoại lệ kèm lý do | `ship_exceptions` |
| NCR (mức độ, xử lý, ảnh, theo dõi), CAPA 5-Why | `ncrs`, `capas` |
| Có tiêu chí FAIL thì cần ảnh bằng chứng | Quy tắc trong template |
| Tải việc QC, tiến độ PO, thư viện ảnh, thông báo, giao diện sáng/tối | Giữ nguyên |

## 2. Nghiệp vụ chuyển thành cấu hình động

| Đang viết cứng | Chuyển thành |
|---|---|
| 11A–11H (WW, PLY, DIR, PIG, FIN, LCR, UVC, PHL), mỗi loại một hàm vẽ | 8 template JSON nạp bằng seed, sửa được trong Template Builder |
| `wwKL()` – kết luận từng dòng hàng trắng | Công thức cột |
| `dE()` – ΔE X-Rite, ngưỡng tô đỏ 1.0 | Công thức cột + cột kết quả |
| `AQL_TABLE` – cỡ mẫu theo số lượng | Danh mục tra ngưỡng `AQL_G2`, hàm `LOOKUP` |
| Danh sách lỗi TC-VHGLF, cấp mặt ván, bám dính | Danh mục |
| `printReport()` / BM-VHGLF-02 | Report layout có phiên bản |
| Màn hình "Đóng container" riêng | Phiếu nhóm "Đóng hàng" dùng cùng engine |

## 3. Kiến trúc

```
apps/web   React PWA: Template Builder · Form Renderer · Report Builder · Sync Engine (IndexedDB)
apps/api   Fastify: Registry · Workflow · Media · Audit · Sync · Report (PDF/Excel)
packages/shared   Expression engine · Rule Engine · Validator · Report renderer (dùng chung web + api)
PostgreSQL 16 (JSONB cho định nghĩa, bảng quan hệ cho tra cứu) · Ảnh lưu ở volume riêng
```

`packages/shared` chạy nguyên bản ở cả hai phía nên công thức và quy tắc chỉ có một định nghĩa. Frontend tính để phản hồi ngay; backend tính lại từ đầu và chỉ lưu kết quả của mình.

## 4. Template Schema

```jsonc
form: { components: [ {
  id: "f_x1",            // ổn định, không đổi khi đổi tên/mã
  key: "do_am",          // mã trường, hiển thị trong công thức
  type, label, help, width: 1..12, unit, required, default, min, max, decimals,
  options: [{ value, label, tone }], catalog: "MA_DANH_MUC", source: "po.qty",
  viewRoles, editRoles, visibleWhen, requiredWhen, formula, validations,
  children: [],                       // section / tabs / tab / group
  columns: [], fixedRows: [], rowSource: "fixed|poLines|none", allowAdd  // table / checklist / repeat
} ] }
```

Công thức lưu theo ID (`{f_x1}`, `{f_bang.c_dai}`, `{row.c_dai}`) và hiển thị theo mã, nên đổi tên hoặc đổi mã không làm hỏng công thức hay dữ liệu cũ.

## 5. Rule Schema

```jsonc
{ id, name, enabled, table: "f_bang" | null,          // table: chạy theo từng dòng
  when: { op: "and|or", items: [ { left, cmp, right } | nhóm lồng ] },
  then: [ action ], else: [ action ] }
operand: { kind: "field|row|agg|context|const|expr", ... }
action:  setValue | require | requirePhoto | show | hide | error | warn | blockSubmit | proposeNcr | notifyLead
```

Trường chưa nhập làm điều kiện thành *chưa xác định*: không chạy THEN lẫn ELSE. Nhờ vậy phiếu trống không bị kết luận FAIL hoặc PASS.

## 6. Workflow Schema

```jsonc
{ levels: [ { id, name, approver: { type: "role|user|creator", value }, condition } ],
  requireExceptionIfOpenNcr: true, ncrMode: "suggest|onSubmit|onApprove",
  onApproved: [ { type: "notify", roles: [] } ] }
```

## 7. Report Schema

```jsonc
{ page: { size: "A4|A3", orientation, margin }, header: [block], body: [block], footer: [block] }
block: logo | text | fields | table | photos | conclusion | signatures | ncr | approvals | divider | spacer | pageBreak
```

## 8. Database

- Định danh: `roles, permissions, role_permissions, users, user_permissions, sessions`
- Danh mục: `factories, products, catalogs, catalog_items, purchase_orders, po_lines, po_followers, ship_exceptions`
- Template: `templates, template_versions(form_schema, rule_definitions, workflow_definition), report_templates, report_versions`
- Vận hành: `inspections, inspection_pos, inspection_followers, inspection_answers, inspection_snapshots, approval_history, attachments, ncrs, capas`
- Hệ thống: `audit_logs, sync_operations, notifications, settings`

`inspection_answers` trải phẳng từng trường/ô (`num_value`, `text_value`, có index) để thống kê. Trigger chặn sửa template/report đã phát hành, snapshot và audit log ở tầng database.

## 9. Offline và đồng bộ

1. Khi có mạng, phiếu được giao được tải về IndexedDB cùng template đã khóa và dữ liệu PO.
2. Mỗi thay đổi ghi vào IndexedDB trước, rồi mới vào hàng đợi.
3. Ảnh tải lên trước với ID do máy tạo (gửi lại không trùng), sau đó mới gửi phiếu.
4. Mỗi lần gửi có `opId`; server lưu kết quả theo `opId` nên gửi lại trả đúng kết quả cũ.
5. `baseRev` khác `rev` trên server → xung đột; người dùng chọn theo từng trường.
6. Server chỉ nhận nộp phiếu khi mọi ảnh được tham chiếu đã có trên server.
7. Đồng bộ chạy khi app đang mở; không dựa vào Background Sync.

## 10. Giả định và điểm cần VHG xác nhận

| # | Nội dung | Cách làm tạm |
|---|---|---|
| 1 | Độ ẩm plywood: mockup ghi cả `≤ 12%` và `8–10%` | Theo BM-VHGLF-02: 8–10% |
| 2 | Dung sai dài/rộng/dày ván: mockup chỉ ghi "theo PO/PPS" | Để trống; QC nhập chuẩn min/max theo PO |
| 3 | Ngưỡng ΔE 1.0 | Lấy từ mockup, chưa có văn bản gốc |
| 4 | Bảng cỡ mẫu AQL G-II | Chép từ mockup; chưa có số chấp nhận/loại (Ac/Re) nên không tự kết luận theo Ac/Re |
| 5 | Mẫu Final/Đóng gói (11E) | Mockup ghi rõ là đề xuất, KH chưa gửi mẫu |
| 6 | Người soạn template không tự duyệt | Bật mặc định, đổi được trong Cài đặt |
| 7 | Merchandiser | Chỉ xem PO/phiếu được thêm theo dõi |
| 8 | PO từ Base Service (sơ đồ bước 01) | Chưa có API; nhập PO trên giao diện hoặc qua `POST /api/pos` |
| 9 | Dùng lại kết quả QC giữa các PO, điều kiện công đoạn trước (sơ đồ bước 06, 08) | Mockup không có quy tắc; chưa làm |
| 10 | Người thực hiện phiếu tự duyệt phiếu của mình | Không được, trừ Admin |
| 11 | Ô AQL Major/Minor trên phiếu Final | Dùng làm ngưỡng tỷ lệ lỗi (%) để đề xuất NCR, không phải số chấp nhận/loại theo bảng AQL |
| 12 | Merchandiser xem kết quả khi nào | Chỉ sau khi QC nộp phiếu |
| 13 | Quyền cài đặt hệ thống, tài khoản, nhật ký | Mặc định chỉ Admin; Admin cấp thêm được cho từng người |
| 14 | Bố cục BM-VHGLF-02 | Dựng theo nội dung trong mockup; chưa đối chiếu với bản giấy chính thức |
| 15 | Giờ in trên báo cáo | Giờ Việt Nam (UTC+7) cho mọi nhà máy, kể cả Campuchia (cùng múi giờ) |
| 16 | Logo trên báo cáo | Lấy logo trong mockup; đổi ở Cài đặt |

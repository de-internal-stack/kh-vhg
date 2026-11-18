# Quy tắc nghiệp vụ

Nguồn: prototype `vhg-qc.html` (giữ nguyên trong `apps/web/public/legacy/app.js`). Server thực thi lại các quy tắc về quyền và trạng thái (`apps/api/src/sync/rules.ts`).

## Vai trò
| Vai trò | Thấy | Được làm |
|---|---|---|
| Admin | Tất cả | Tất cả + quản lý tài khoản |
| Lead QC | Tất cả | Tạo & giao phiếu, giao lại, duyệt/trả lại, NCR/CAPA, đóng container, ngoại lệ giao hàng |
| QC | Phiếu được giao/đang theo dõi; PO, NCR liên quan; lệnh đóng container được giao | Làm & nộp phiếu của mình, chụp ảnh, tạo NCR, theo dõi |
| Merchandiser | Phiếu đang theo dõi + PO/NCR liên quan | Chỉ xem; được theo dõi/bỏ theo dõi |

## Trạng thái phiếu (server kiểm tra)
```
pending → draft | submitted
draft → submitted | pending
rejected → draft | submitted
submitted → approved | rejected   (chỉ Lead/Admin; trả lại bắt buộc có lý do)
approved → (kết thúc)
```
- QC chỉ sửa phiếu **được giao cho mình**, không đổi: người giao/nhận, loại, PO, hạn, ngày duyệt, lý do trả lại. Phiếu đã nộp/đã duyệt bị khoá với QC.
- Lịch sử phiếu (`history`) chỉ được thêm, không được sửa/xoá.
- `approvedAt` do server đóng dấu.

## NCR / CAPA / khác
- QC tạo NCR do chính mình; được sửa NCR của mình khi chưa đóng, trừ trạng thái/hướng xử lý/CAPA; thêm ảnh vào NCR trong phạm vi.
- CAPA, ngoại lệ giao hàng: Lead/Admin.
- Lệnh đóng container: Lead/Admin tạo; QC được giao cập nhật checklist/hoàn thành.
- Thông báo: người tạo phải là chính mình; chỉ người nhận được đánh dấu đã đọc.

## Ảnh
- Ảnh luôn thuộc một bản ghi (phiếu/NCR/lệnh đóng container). Ảnh bị gỡ khỏi bản ghi được đánh dấu "không còn tham chiếu" và chỉ xoá file sau 30 ngày (GC).
- Phiếu không được coi là "đồng bộ hoàn tất" khi còn ảnh chờ tải lên (hiển thị "Thiếu ảnh").

## Giả định đã đưa ra (cần xác nhận nếu khác)
1. Panel chi tiết PO chỉ liệt kê phiếu trong phạm vi của QC/Merchandiser (prototype liệt kê cả phiếu của người khác). QC chỉ thấy lệnh đóng container **được giao cho mình** (prototype hiển thị tất cả lệnh cho QC). Lý do: thống nhất phạm vi dữ liệu theo phân công.
2. Phiên offline tối đa **7 ngày** kể từ lần xác thực online gần nhất (`OFFLINE_SESSION_DAYS`).
3. Ảnh thường: cạnh dài 1920 px, JPEG q≈0,82; chế độ "chất lượng cao" (chứng từ/chữ nhỏ) 4096 px, q≈0,92.
4. Công thức trong biểu mẫu (KL, tổng lỗi, ΔE…) vẫn tính ở client như prototype; server chưa tính lại (APP_AUDIT A-20).

# Hướng dẫn sử dụng

## Admin và Lead: tạo loại phiếu mới

1. Vào **Mẫu phiếu → Tạo mẫu phiếu**, đặt tên, mã, nhóm, số hiệu tài liệu. Có thể nhân bản mẫu có sẵn hoặc **Nhập từ file** JSON.
2. Tab **Biểu mẫu**: kéo thành phần từ cột trái vào giữa, hoặc bấm để thêm. Mục **Dựng sẵn** có sẵn khối thông tin PO, bảng đo dung sai và các khối thường dùng. Bấm vào thành phần để cấu hình ở cột phải.
3. Bảng: tab **Dòng** chọn dòng cố định, dòng theo PO hoặc QC tự thêm. Dòng cố định dán được từ Excel. Kết luận bảng tạo bằng nút **Theo cột Kết quả**.
4. Tab **Quy tắc**: đặt NẾU – THÌ – NGƯỢC LẠI. Phạm vi là cả phiếu hoặc từng dòng của bảng. Hành động gồm đặt giá trị, bắt buộc nhập, yêu cầu ảnh, ẩn/hiện, cảnh báo, chặn nộp, đề xuất NCR, báo Lead.
5. Tab **Luồng duyệt**: thêm cấp duyệt, chọn vai trò hoặc người duyệt, điều kiện áp dụng, cách xử lý NCR.
6. Tab **Xem trước và nhập thử**: nhập như QC trên máy tính hoặc điện thoại, bấm **So với máy chủ** để đối chiếu kết quả.
7. **Gửi duyệt**. Người khác có quyền duyệt mở mẫu và chọn **Phát hành**. Người gửi không tự duyệt được, trừ khi Admin đổi trong Cài đặt.

Sửa mẫu đã phát hành: chọn **Tạo phiên bản mới**. Phiếu đang làm giữ nguyên phiên bản cũ; phiếu giao sau dùng phiên bản mới. **So sánh** cho biết khác nhau giữa hai phiên bản.

### Công thức

Viết giống Excel, tham chiếu trường bằng mã trong ngoặc nhọn. Số thập phân trong công thức dùng dấu chấm, tham số cách nhau bằng dấu phẩy.

| Mục đích | Công thức |
|---|---|
| Sai lệch trong một dòng | `ABS({row.thuc_te}-{row.chuan})` |
| Kết quả dòng | `IF(ABS({row.thuc_te}-{row.chuan})<={row.dung_sai},"PASS","FAIL")` |
| Đếm dòng không đạt | `COUNTIF({bang_do.ket_qua},"FAIL")` |
| Tổng số lỗi nặng | `SUMIF({loi.muc_do},"critical",{loi.so_luong})` |
| Tỷ lệ lỗi | `ROUND({tong_loi}/{so_luong_kiem}*100,2)` |

Hệ thống báo ngay khi công thức sai cú pháp, sai kiểu, tham chiếu trường không tồn tại hoặc tạo vòng lặp.

### Báo cáo PDF và Excel

Mở mẫu, tab **Báo cáo → Tạo báo cáo**. Kéo các khối để sắp xếp, chọn khổ A4 hoặc A3, dọc hoặc ngang, xem trước bên phải, tạo **PDF thử**, rồi **Phát hành**. Phiếu đã duyệt giữ đúng bố cục tại thời điểm duyệt.

Trình thiết kế mẫu và báo cáo cần màn hình máy tính.

## Lead: giao và duyệt phiếu

- **Tổng quan**: số liệu chung; tab **Báo cáo** thống kê theo tuần, tháng, quý.
- **Purchase Orders → + Tạo phiếu kiểm tra**: tìm PO, bấm loại kiểm tra, chọn người được giao và hạn rồi **Tạo phiếu**; phiếu vừa tạo mở ra ngay. Muốn gộp nhiều PO hoặc giao nhiều người, bấm dòng **Thêm PO, người kiểm tra hoặc người theo dõi**. Bấm vào một PO để xem thông tin, lịch sử kiểm tra và container.
- **Đóng container → + Tạo lệnh đóng**: chọn PO, nhập số container (nếu có), ngày đóng và QC; số container và ngày đóng được điền sẵn vào phiếu.
- **Nhân sự QC**: số phiếu đang làm, quá hạn, đã nộp của từng người.
- **Phiếu chờ duyệt**: xem dữ liệu, ảnh, báo cáo rồi **Duyệt phiếu** hoặc **Trả lại** kèm lý do. Phiếu còn NCR mở chỉ duyệt được bằng **Duyệt ngoại lệ** kèm lý do.
- PO còn NCR mở bị chặn xuất hàng cho đến khi đóng NCR hoặc có duyệt ngoại lệ.
- **Thông tin và lịch sử → Kiểm tra**: xác nhận hồ sơ và ảnh không bị thay đổi sau khi duyệt.

## QC: nhập phiếu trên điện thoại

1. Đăng nhập khi có mạng. Chọn **Thêm vào màn hình chính** trong trình duyệt để mở như ứng dụng.
2. Mở app một lần khi có mạng trước khi vào khu vực mất sóng, để phiếu được tải về máy.
3. Nhập phiếu, chụp ảnh. App tự lưu sau mỗi thay đổi.
4. Bấm **Nộp phiếu**. Nếu còn thiếu, danh sách hiện ra; bấm từng mục để tới đúng chỗ.

| Trạng thái | Ý nghĩa |
|---|---|
| Đã lưu trên thiết bị | Chỉ mới có trên điện thoại này |
| Chờ đồng bộ | Sẽ gửi khi có mạng |
| Đang đồng bộ | Đang gửi |
| Đã đồng bộ | Máy chủ đã xác nhận nhận đủ |
| Đồng bộ thất bại | Chưa gửi được; mở **Đồng bộ** để xem lý do và thử lại |
| Xung đột dữ liệu | Phiếu bị sửa ở nơi khác; chọn giữ bản nào cho từng mục |

**Lưu ý:** đồng bộ chỉ chạy khi app đang mở. Không xóa dữ liệu trình duyệt và không đổi máy khi chưa thấy "Đã đồng bộ".

## Merchandiser

Xem tiến độ, phiếu, ảnh và báo cáo của các PO mình được thêm theo dõi. Kết quả chỉ hiện sau khi QC nộp phiếu.

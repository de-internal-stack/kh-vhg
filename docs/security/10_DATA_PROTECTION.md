# 10 — Bảo vệ dữ liệu cá nhân (tham chiếu Nghị định 13/2023/NĐ-CP)

> Tài liệu này mô tả **thực trạng kỹ thuật** của VHG QC để hỗ trợ bộ phận pháp chế/DPO lập hồ sơ. Đây **không phải** kết luận tuân thủ pháp luật. Các mục ghi "Cần xác nhận" phải do doanh nghiệp quyết định.

## 1. Kiểm kê dữ liệu cá nhân

| Dữ liệu | Chủ thể | Nơi lưu | Mục đích | Phân loại (NĐ13) | Thời hạn lưu |
|---|---|---|---|---|---|
| Họ tên, tên đăng nhập, vai trò, đơn vị, viết tắt | Nhân viên, nhân sự thuê ngoài | PostgreSQL `users`; danh bạ đồng bộ xuống thiết bị mọi người dùng | Phân công kiểm định, hiển thị người thực hiện | Cơ bản | Trong thời gian làm việc; tài khoản bị khoá chứ không xoá (giữ tính toàn vẹn của lịch sử phiếu). **Cần xác nhận** chính sách khi nhân viên nghỉ việc |
| Mật khẩu (hash scrypt), secret 2FA (mã hoá AES-GCM), mã khôi phục (hash) | Người dùng | `users` | Xác thực | Thông tin xác thực (không phải "nhạy cảm" theo NĐ13, nhưng được bảo vệ như dữ liệu mật) | Như tài khoản |
| Phiên đăng nhập: user-agent, thời điểm | Người dùng | `sessions` | Bảo mật, quản lý thiết bị | Cơ bản | Xoá 30 ngày sau khi hết hạn/thu hồi (`retention.ts`) |
| Địa chỉ IP, hành động | Người dùng, người truy cập | `audit_logs` | Điều tra sự cố, truy vết | Cơ bản | IP bị xoá sau **90 ngày**; dòng audit xoá sau **2 năm** (`retention.ts`) |
| Ảnh hiện trường | Có thể chụp lại người lao động tại nhà máy | Object storage, cache thiết bị | Bằng chứng chất lượng | Cơ bản (hình ảnh cá nhân, nếu có người trong ảnh) | Theo vòng đời phiếu; ảnh không còn tham chiếu bị xoá sau 30 ngày (GC). Đã xoá EXIF/GPS khi tải lên |
| Payload webhook Base Service (có thể chứa tên khách hàng, tài khoản ngân hàng, mã số thuế) | Khách hàng/đối tác của doanh nghiệp | `webhook_events` | Đối chiếu tích hợp | Cơ bản; **thông tin tài khoản ngân hàng là dữ liệu cá nhân nhạy cảm** nếu thuộc cá nhân (NĐ13 Điều 2.4) | Payload thô xoá sau **180 ngày** (giữ metadata). **Khuyến nghị:** yêu cầu Base Service không gửi các trường không cần cho QC |
| Dữ liệu trên thiết bị (IndexedDB, cache ảnh) | Người dùng | Trình duyệt/PWA | Làm việc offline | Như trên | Xoá khi đăng xuất (mặc định); cache ảnh xoá ở mỗi lần đăng xuất/đăng nhập |
| Bản backup | Tất cả | `BACKUP_DIR` + nơi sao lưu ngoài máy chủ | Khôi phục | Như dữ liệu gốc | `BACKUP_RETENTION_DAYS` (mặc định 30); mã hoá khoá công khai |

## 2. Biện pháp kỹ thuật đã có
- Mã hoá đường truyền bằng HTTPS (Caddy); HSTS.
- Phân quyền theo vai trò và phạm vi dữ liệu, thực thi ở server; có test hồi quy (`apps/api/test/security.test.ts`).
- Least privilege trong DB; audit log chỉ được ghi thêm đối với ứng dụng.
- Xác thực 2 lớp bắt buộc cho admin; khoá tài khoản sau 5 lần sai; phiên có hạn tuyệt đối.
- Backup được mã hoá, private key giữ ngoài server.
- Nhật ký truy vết có `request_id`, kèm cảnh báo hành vi bất thường.
- Tối thiểu hoá dữ liệu: xoá EXIF/GPS của ảnh, xoá IP sau 90 ngày, xoá payload webhook sau 180 ngày.

## 3. Việc doanh nghiệp cần làm (Cần xác nhận)
1. **Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân** (NĐ13 Điều 24) và cập nhật khi hệ thống thay đổi.
2. Xác định **căn cứ xử lý**: hợp đồng lao động/quy chế nội bộ cho nhân viên; thoả thuận với nhân sự thuê ngoài và đối tác (Merchandiser bên ngoài).
3. **Thông báo xử lý dữ liệu** cho người dùng (nội dung, mục đích, thời hạn ở mục 1).
4. Quy trình xử lý **yêu cầu của chủ thể dữ liệu** (xem, sửa, xoá). Tài khoản hiện chỉ khoá được, không xoá được (để giữ lịch sử phiếu); xoá hoặc ẩn danh theo yêu cầu cần được thiết kế riêng nếu doanh nghiệp yêu cầu.
5. **Thông báo vi phạm** cho cơ quan chức năng (A05) trong **72 giờ** (NĐ13 Điều 23). Cảnh báo `security.alert` và audit log là đầu vào kỹ thuật cho quy trình này.
6. Xác nhận **nơi đặt máy chủ và bản sao lưu ngoài máy chủ** (nếu ở nước ngoài thì áp dụng quy định chuyển dữ liệu ra nước ngoài, NĐ13 Điều 25).
7. Rà soát với Base Service để chỉ gửi các trường PO cần cho QC (giảm dữ liệu ngân hàng/thuế).

## 4. Vận hành
- Retention chạy hằng ngày **bằng role owner**:
  `docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm migrate node dist/scripts/retention.js`
  Thời hạn đặt bằng biến `RETENTION_*`; chạy thử bằng `RETENTION_DRY_RUN=true`.
- Mỗi lần chạy ghi một dòng audit `system.retention` kèm số bản ghi đã xử lý.

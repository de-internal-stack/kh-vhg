# Triển khai và vận hành

## Bằng Docker

```bash
cp .env.production.example .env.production    # điền DOMAIN và DB_PASSWORD
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production exec app node apps/api/src/seed.ts
```

Lệnh cuối nạp danh mục, 8 mẫu phiếu và in **mật khẩu tạm của admin**; lần đăng nhập đầu bắt buộc đổi. Dữ liệu demo bị chặn trên production.

Caddy tự xin chứng chỉ HTTPS cho `DOMAIN`, nên tên miền phải trỏ về máy chủ và mở cổng 80, 443. **HTTPS là bắt buộc**: thiếu HTTPS thì điện thoại không cài được app và không mở được phiếu khi mất mạng.

## Không dùng Docker

Đặt biến môi trường, chạy `npm ci && npm run build`, `node apps/api/src/seed.ts`, rồi giữ `node apps/api/src/server.ts` chạy bằng trình quản lý dịch vụ, sau một reverse proxy có HTTPS. Migration tự chạy khi khởi động.

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL | bắt buộc |
| `HOST`, `PORT` | Địa chỉ lắng nghe | `127.0.0.1`, `4000` |
| `MEDIA_DIR` | Thư mục lưu ảnh | `.data/media` |
| `COOKIE_SECURE` | Đặt `1` khi chạy HTTPS | tắt |
| `TRUST_PROXY` | Đặt `1` khi đứng sau reverse proxy; không bật nếu app mở thẳng ra ngoài | tắt |
| `CHROME_PATH` | Chrome/Chromium để xuất PDF | tự tìm |
| `CHROME_NO_SANDBOX` | Đặt `1` trong container | tắt |
| `ADMIN_PASSWORD` | Mật khẩu tạm của admin lúc nạp lần đầu | sinh ngẫu nhiên |
| `LOGIN_LIMIT` | Số lần đăng nhập mỗi 10 phút trên một địa chỉ IP | `30` |
| `DB_POOL`, `LOG_LEVEL` | Số kết nối database, mức log | |

Nếu nhiều QC dùng chung một địa chỉ IP ở nhà máy và gặp lỗi "Đăng nhập quá nhiều lần", hãy tăng `LOGIN_LIMIT`.

## Sao lưu

Phải sao lưu **cả hai**: database và thư mục ảnh. Thiếu ảnh thì báo cáo thiếu hình và kiểm tra toàn vẹn sẽ báo lỗi.

```bash
docker compose --env-file .env.production exec -T db pg_dump -U vhg -Fc vhg_qc > vhg_qc.dump
docker compose --env-file .env.production cp app:/data/media ./media-backup
```

Sao lưu database trước, ảnh sau, để mọi ảnh có trong database đều có tệp. Nên thử khôi phục trên máy khác định kỳ.

## Cập nhật phiên bản

Sao lưu, lấy mã mới, chạy lại `up -d --build`. App trên điện thoại tải bản mới ở lần mở có mạng kế tiếp; dữ liệu chưa đồng bộ vẫn giữ nguyên.

## Theo dõi

- `GET /api/health` trả `{ ok: true }` khi app và database hoạt động.
- Nhật ký thao tác xem ở **Quản trị → Nhật ký hệ thống**. Bảng này chỉ ghi thêm, database chặn sửa và xóa.
- Ảnh lưu trên ổ đĩa của một máy chủ. Muốn chạy nhiều máy chủ, thay `apps/api/src/media.ts` bằng kho lưu trữ dùng chung.

## Bảo mật đã áp dụng

- Mật khẩu băm scrypt; khóa tài khoản 15 phút sau 8 lần sai; giới hạn theo IP.
- Phiên lưu dạng băm, cookie HttpOnly và SameSite=Strict; đổi hoặc đặt lại mật khẩu thì hủy các phiên khác.
- Mọi quyền và phạm vi dữ liệu kiểm tra ở API. Người được ủy quyền quản lý tài khoản không đụng được tài khoản Admin và không cấp được quyền mình không có.
- Công thức và quy tắc chạy bằng bộ phân tích riêng, không dùng `eval`. API tính lại toàn bộ kết quả, không tin số liệu từ trình duyệt.
- Ảnh nhận diện theo nội dung tệp (JPG, PNG, WebP), tối đa 12 MB, chỉ xem được khi có quyền xem phiếu.
- PDF dựng trong trình duyệt tắt JavaScript và chặn truy cập mạng.
- Dữ liệu offline nằm trong trình duyệt của thiết bị, không mã hóa riêng. Nên bật khóa màn hình trên điện thoại của QC.

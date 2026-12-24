# VHG QC

Web app quản lý kiểm tra chất lượng. Admin và Lead tự thiết kế loại phiếu, công thức, quy tắc, luồng duyệt và báo cáo PDF ngay trên giao diện; QC nhập phiếu trên điện thoại, kể cả khi mất mạng.

## Chạy thử trên máy

Cần Node.js 24 trở lên, PostgreSQL 16 (chỉ cần phần mềm, dự án tự tạo cụm dữ liệu riêng ở cổng 5544) và Chrome hoặc Edge để xuất PDF.

```bash
npm install
npm run db:start          # PostgreSQL riêng của dự án, dữ liệu ở .data/pg
npm run seed -- --demo    # 8 mẫu phiếu và dữ liệu mẫu; bỏ --demo nếu chỉ cần mẫu phiếu và tài khoản admin
npm run build
npm start                 # http://localhost:4000
```

Tài khoản demo, mật khẩu chung `Vhg@12345` (chỉ dùng để chạy thử):

| Vai trò | Tên đăng nhập |
|---|---|
| Admin | `admin` |
| Lead QC | `tin`, `tramy` |
| QC | `dly`, `thaivan`, `vansu`, `thuyyen`, `ngoc`, `kent` |
| Merchandiser | `yenmer`, `halinh` |

Dừng database: `npm run db:stop`. Khi sửa giao diện: `npm run api` và `npm run web` ở hai cửa sổ.

## Kiểm thử

```bash
npm run typecheck
npm test            # công thức, quy tắc, báo cáo
npm run test:api    # API và phân quyền
npm run test:e2e    # kịch bản đầu-cuối trên trình duyệt thật (cần build trước)
node e2e/tour.mjs   # chụp mọi trang theo vai trò, đo tràn ngang, tương phản, nhãn ô nhập
```

`test:api` và các lệnh trong `e2e/` cùng dựng lại database `vhg_qc_test`, không chạy song song.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `packages/shared` | Bộ máy công thức, quy tắc, kiểm tra cấu hình, dựng báo cáo; web và API dùng chung |
| `apps/api` | Fastify, PostgreSQL, migration, xuất PDF và Excel |
| `apps/web` | React PWA: thiết kế mẫu, nhập phiếu, thiết kế báo cáo, đồng bộ offline |
| `e2e` | Kịch bản trình duyệt |

## Tài liệu

- [Phân tích, kiến trúc, schema và giả định](docs/01-phan-tich-va-ke-hoach.md)
- [Triển khai và vận hành](docs/02-trien-khai-va-van-hanh.md)
- [Hướng dẫn sử dụng](docs/03-huong-dan-su-dung.md)
- [Hợp đồng API](docs/04-api.md)

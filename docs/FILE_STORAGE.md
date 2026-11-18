# Lưu trữ file

- PostgreSQL bảng `attachments`: metadata + quan hệ. File thật ở Object Storage.
- Interface `ObjectStorage` (`apps/api/src/storage`): `put/get/exists/delete/ping`. Driver:
  - `s3` — bất kỳ dịch vụ S3-compatible (SeaweedFS trong Docker Compose, AWS S3, GCS interop, Cloudflare R2, MinIO…).
  - `fs` — thư mục local (máy đơn / test). Ghi atomic (tmp + rename), chặn path traversal.
- Object key do hệ thống sinh: `att/<yyyy>/<mm>/<uuid>.jpg` và `…_t.jpg` (thumbnail). Không bao giờ dùng tên file người dùng.
- Bucket private: driver S3 bật Block Public Access (nếu nhà cung cấp hỗ trợ); không cấp URL công khai. File được phát qua `/files/<uuid>/full|thumb` **sau khi** kiểm tra quyền xem bản ghi sở hữu ảnh. Không dùng presigned URL (upload qua API để kiểm tra nội dung, quyền và checksum trước khi ghi).

## Về MinIO
Bản mã nguồn mở của MinIO server đã ngừng phát hành và bảo trì (dl.min.io trả `410 Gone`, không còn bản vá bảo mật). Docker Compose mặc định dùng **SeaweedFS** (Apache-2.0, còn phát triển). Có thể thay bằng S3 managed bằng cách đặt `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` và bỏ service `s3`. Nếu doanh nghiệp vẫn muốn MinIO (image cũ hoặc bản thương mại), driver `s3` dùng được không cần sửa code.

## Vòng đời ảnh
1. Client tạo UUID + checksum, lưu Blob trên máy.
2. Upload `PUT /api/v1/attachments/<uuid>` sau khi bản ghi đã lên server (409 `entity_missing` → thử lại sau).
3. Server kiểm tra ảnh, bỏ metadata, tạo thumbnail, ghi object, ghi metadata, đánh dấu tham chiếu.
4. Mỗi lần bản ghi thay đổi, server cập nhật `unreferenced_at` của các ảnh của bản ghi.
5. `npm run gc:attachments` (hằng ngày): ảnh không còn tham chiếu > 30 ngày (`GC_RETENTION_DAYS`) → xoá object, xoá mềm metadata; `GC_DRY_RUN=true` để xem trước.

Xoá bản ghi không ảnh hưởng ảnh của bản ghi khác (ảnh gắn đúng `entity_type/entity_id`).

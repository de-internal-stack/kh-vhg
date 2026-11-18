# Xử lý ảnh

## Trên thiết bị (`apps/web/src/core/image.ts`)
| Bước | Mặc định | Chất lượng cao (chứng từ/chữ nhỏ) |
|---|---|---|
| Định dạng nhận | JPG, PNG, WebP, HEIC/HEIF (nếu trình duyệt giải mã được) | như trên |
| Dung lượng gốc tối đa | 20 MB/ảnh | 20 MB |
| Số ảnh mỗi lần chọn | 20 | 20 |
| Cạnh dài tối đa | 1920 px | 4096 px |
| Nén | JPEG q 0,82 | JPEG q 0,92 |
| Giữ nguyên (không nén lại) | JPEG ≤ 1920 px và ≤ 1 MB | JPEG ≤ 4096 px và ≤ 8 MB |
| Thumbnail | 360 px, JPEG q 0,72 | như trên |

- Hướng ảnh: giải mã với `imageOrientation: 'from-image'` (EXIF), fallback `<img>`.
- Vẽ lại qua canvas → loại bỏ EXIF/GPS. Ảnh giữ nguyên byte sẽ được server bỏ metadata.
- Xử lý tuần tự từng ảnh, giải phóng canvas ngay → không treo/đầy RAM điện thoại.
- HEIC không đọc được (Chrome/Android) → thông báo rõ, hướng dẫn chọn "Tương thích nhất" trên iPhone. iPhone Safari tự chuyển HEIC → JPEG khi chọn ảnh.
- Tuỳ chọn "Ảnh chất lượng cao" bật trong bảng Đồng bộ (mobile) hoặc hộp thêm ảnh (desktop).
- Tham số nằm trong `DEFAULT_POLICY` (một chỗ duy nhất).

## Trên server (`apps/api/src/attachments/image.ts`, sharp/libvips)
- Đọc **nội dung** thật (không tin đuôi file/MIME): chỉ JPEG/PNG/WebP; SVG, file giả mạo, file hỏng → 422.
- Giới hạn điểm ảnh sau giải mã `MAX_IMAGE_PIXELS` (50 MP) chống "decompression bomb"; giới hạn dung lượng `MAX_UPLOAD_MB` (25).
- Có EXIF/ICC/XMP hoặc orientation ≠ 1 → xoay đúng hướng + mã hoá lại (q 90) để **xoá metadata (gồm GPS)**; không thì giữ nguyên byte (không nén lặp).
- Kiểm tra checksum SHA-256 khớp với client.
- Thumbnail ≤ `THUMB_MAX_EDGE` (360 px).

# Sao lưu & khôi phục

Sao lưu DB mà không sao lưu ảnh là **chưa đủ**. `deploy/scripts/backup.sh` sao lưu cả hai:

| Bước | Nội dung |
|---|---|
| 1 | `pg_dump -Fc` toàn bộ DB + `schema.sql` |
| 2 | Sao chép toàn bộ bucket ảnh bằng rclone (`objects/`) |
| 3 | Lưu `docker-compose.yml`, `Caddyfile`, số lượng object, checksum file dump |

**Tính nhất quán:** DB được dump trước, ảnh sao chép sau. Ảnh chỉ bị GC xoá 30 ngày sau khi không còn được tham chiếu, nên mọi ảnh mà bản dump tham chiếu đều có trong bản sao ảnh. Không cần dừng hệ thống.

Lưu giữ: `BACKUP_RETENTION_DAYS` (mặc định 30). **Phải chép thư mục backup ra ngoài máy chủ** (máy khác/cloud) — backup cùng ổ đĩa không bảo vệ được khi hỏng VM.

`deploy/.env` chứa secrets — sao lưu riêng vào kho bí mật của doanh nghiệp, không để chung với backup dữ liệu.

## Khôi phục
```bash
sh deploy/scripts/restore.sh /var/backups/vhgqc/20261117T020000Z   # gõ RESTORE để xác nhận
sh deploy/scripts/verify-restore.sh                                  # mọi ảnh trong DB đều có file
```
Script dừng API, tạo lại DB từ dump, đồng bộ ảnh về bucket, khởi động lại.

## Diễn tập khôi phục (nên làm mỗi quý)
1. Dựng một VM thử, triển khai cùng phiên bản.
2. Chép một bản backup sang, chạy `restore.sh`, rồi `verify-restore.sh` → `missingObjects: 0`.
3. Đăng nhập, mở vài phiếu có ảnh, so sánh với hệ thống thật.
4. Ghi lại thời gian khôi phục (RTO) và thời điểm backup (RPO = tối đa 24 h với lịch hằng ngày).

> Trạng thái kiểm thử: đã diễn tập trên Docker Desktop (xoá sạch → khôi phục → 0 ảnh thiếu). Diễn tập lại trên máy chủ thật trước khi go-live.

## Dữ liệu chưa đồng bộ trên thiết bị
Backup server không chứa dữ liệu chỉ nằm trên điện thoại. Người dùng có thể **Xuất bản sao lưu** (bảng Đồng bộ) và **Khôi phục từ tệp** trên thiết bị cùng tài khoản.

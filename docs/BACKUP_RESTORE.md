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

## Mã hoá backup & bản sao ngoài máy chủ (bắt buộc cho Production)

1. **Tạo cặp khoá một lần, trên máy quản trị (không phải server):**
   `sh deploy/scripts/backup-crypto.sh keygen ./backup-keys` → `backup-pub.pem` (đưa lên server) và `backup-key.pem` (private, có passphrase).
   Cất `backup-key.pem` + passphrase **ngoài server** (password manager / USB trong két). Mất khoá này = không restore được.
2. Trên server, trong `deploy/.env`: `BACKUP_PUBLIC_KEY=/opt/vhgqc/backup-pub.pem`. Từ đó `backup.sh` tạo `<stamp>.tar.gz.enc` + `.key.enc` + `.mac` và **xoá bản rõ**. Nếu biến này trống, script cảnh báo `UNENCRYPTED`.
3. Bản sao ngoài site: khai báo `BACKUP_OFFSITE_REMOTE` và `RCLONE_CONFIG_OFFSITE_*` (tài khoản/vùng S3 khác). Nên bật Object Lock/versioning ở đích để chống xoá do ransomware.
4. Restore bản mã hoá: `BACKUP_PRIVATE_KEY=/duong-dan/backup-key.pem sh deploy/scripts/restore.sh /var/backups/vhgqc/<stamp>.tar.gz.enc`. Script kiểm tra HMAC trước khi giải mã, nếu file bị sửa thì dừng.
5. **Diễn tập restore hằng tháng** trên môi trường staging, ghi lại thời gian thực hiện (RTO) và tuổi bản backup (RPO).

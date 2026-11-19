# Triển khai production (Docker Compose)

> Trạng thái kiểm thử: đã build, chạy, smoke test, restart và diễn tập backup/khôi phục trên Docker Desktop (17/11/2026) — xem TEST_REPORT.md. Chưa chạy trên VM Linux thật.

## Yêu cầu
- VM Linux 2 vCPU / 4 GB RAM / ổ đĩa theo dung lượng ảnh dự kiến (≈ 0,5–1 MB/ảnh), Docker Engine 24+ và Compose v2.
- Tên miền trỏ về VM, mở cổng 80 và 443 (Caddy tự lấy chứng chỉ Let's Encrypt).

## Các bước
```bash
git clone <repo> /opt/vhgqc && cd /opt/vhgqc
cp deploy/.env.example deploy/.env
# Điền APP_DOMAIN, ACME_EMAIL, POSTGRES_PASSWORD, S3_ACCESS_KEY, S3_SECRET_KEY, ADMIN_PASSWORD
#   openssl rand -base64 32   # để sinh mật khẩu
docker build -f deploy/Dockerfile.api -t vhgqc-api:latest .
docker build -f deploy/Dockerfile.web -t vhgqc-proxy:latest .
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --no-build
docker compose -f deploy/docker-compose.yml --env-file deploy/.env ps        # tất cả healthy/running
docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec api node dist/scripts/seed.js   # tạo admin đầu tiên
```
Sau khi đăng nhập admin và đổi mật khẩu: xoá `ADMIN_PASSWORD` khỏi `deploy/.env`.

- Migration DB chạy tự động khi container `api` khởi động (`prisma migrate deploy`). Trước mỗi lần nâng cấp: `sh deploy/scripts/backup.sh`.
- Bucket được tạo tự động, chế độ private.
- Chỉ Caddy mở cổng ra ngoài. PostgreSQL, S3, API chỉ trong mạng nội bộ Docker.
- Dữ liệu nằm trong volume `pg_data`, `s3_data` (không mất khi restart/recreate container; **mất** nếu `docker compose down -v`).

## Smoke test sau triển khai
```bash
BASE=https://<domain> ADMIN_PASSWORD=... node deploy/scripts/smoke.mjs   # tạo dữ liệu thử — chạy trên staging
```

## Mạng nội bộ không có DNS công khai
Đặt `APP_DOMAIN=qc.vhg.local` và thêm `tls internal` vào Caddyfile (hoặc chỉ định chứng chỉ nội bộ). Lưu ý: PWA, camera và service worker **bắt buộc HTTPS**; thiết bị phải tin chứng chỉ.

## Dùng S3 managed thay SeaweedFS
Đặt `S3_ENDPOINT` (VD `https://storage.googleapis.com` hoặc endpoint R2), `S3_REGION`, khoá truy cập, và xoá service `s3` trong compose.

## Tác vụ định kỳ (cron trên VM)
```cron
0 2 * * *  cd /opt/vhgqc && sh deploy/scripts/backup.sh >> /var/log/vhgqc-backup.log 2>&1
30 3 * * * cd /opt/vhgqc && docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec -T api node dist/scripts/gc-attachments.js >> /var/log/vhgqc-gc.log 2>&1
0 4 * * * cd /opt/vhgqc && docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm migrate node dist/scripts/retention.js >> /var/log/vhgqc-retention.log 2>&1   # data retention (docs/security/10_DATA_PROTECTION.md)
```

## Logs
`docker compose ... logs -f api` (JSON, đã ẩn cookie/authorization). Log xoay vòng 5 × 20 MB mỗi service.

## Nghiệm thu sau triển khai
1. `curl https://<domain>/api/health` → `{"status":"ok","db":true,"storage":true}`.
2. Đăng nhập admin, tạo tài khoản Lead + QC.
3. Nạp PO (`PUT /api/v1/admin/pos/:id`) hoặc qua tích hợp nguồn PO.
4. Lead tạo phiếu, QC trên điện thoại thật: cài PWA, tắt mạng, chụp 10 ảnh, lưu, đóng app, mở lại, bật mạng → kiểm tra chip "Đã đồng bộ" và ảnh hiển thị trên máy Lead.
5. `docker compose restart` → dữ liệu và ảnh còn nguyên.
6. Chạy `backup.sh`, khôi phục thử trên máy khác theo `BACKUP_RESTORE.md`.

## Tài khoản cơ sở dữ liệu (least privilege)

| Role | Dùng cho | Quyền |
|---|---|---|
| `vhgqc` (POSTGRES_USER) | migration (service `migrate`), backup/restore, quản trị | superuser — **không** dùng cho API |
| `vhgqc_app` (`APP_DB_PASSWORD`) | API | SELECT/INSERT/UPDATE/DELETE trên bảng nghiệp vụ; `audit_logs` chỉ INSERT/SELECT; không DDL, không `COPY PROGRAM` |
| `vhgqc_readonly` (NOLOGIN) | báo cáo/BI | SELECT (không `sessions`, không `users.password_hash`) |
| `vhgqc_etl` (NOLOGIN) | tích hợp PO | ghi `purchase_orders`, `po_lines`, `webhook_events` |

Khi `docker compose up`, thứ tự chạy là `migrate` → `db-roles` (áp `deploy/db/roles.sql`, idempotent) → `api`.
Tạo login cho BI/ETL: `CREATE ROLE bi_user LOGIN PASSWORD '…' IN ROLE vhgqc_readonly;`.
Sau khi restore DB, `restore.sh` tự chạy lại `db-roles`.

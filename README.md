# VHG QC

Ứng dụng web PWA kiểm soát chất lượng (QC) cho sản xuất nội thất: giao việc theo PO, kiểm tra theo checklist/biểu mẫu BM-VHGLF-02, chụp ảnh hiện trường, NCR/CAPA, đóng container. **Offline-first**: nhập liệu và chụp ảnh khi mất mạng, tự đồng bộ khi có mạng.

## Cấu trúc
```
apps/api    Fastify + Prisma + PostgreSQL + S3 — REST /api/v1, OpenAPI tại /api/docs
apps/web    PWA: UI nghiệp vụ (public/legacy/app.js) + lớp dữ liệu/đồng bộ/ảnh (src/, TypeScript)
deploy/     Docker Compose production, Caddy (HTTPS), backup/restore
e2e/        Playwright end-to-end
docs/       Tài liệu (bắt đầu từ docs/ARCHITECTURE.md)
```

## Chạy local (dev)
Yêu cầu: Node 22+, PostgreSQL 16.
```bash
npm install
cp apps/api/.env.example apps/api/.env      # sửa DATABASE_URL; STORAGE_DRIVER=fs, COOKIE_SECURE=false cho http://localhost
cd apps/api && npx prisma migrate deploy
# tạo admin + (tuỳ chọn) dữ liệu demo của prototype
npm run seed   # đặt ADMIN_PASSWORD, SEED_DEMO=true, DEMO_PASSWORD trong .env trước
npm run dev                                 # API :3000
cd ../web && npm run dev                    # Web :5173 (proxy /api, /files)
```
Tài khoản demo: tên đăng nhập = mã người dùng của prototype (`lead1`, `qc1`…`qc6`, `mer1`, `admin1`, `rv1`, `merch1`), mật khẩu = `DEMO_PASSWORD`.
Service worker chỉ bật ở bản build: `npm -w apps/web run build && npm -w apps/web run preview` (:4173).

## Kiểm thử
```bash
npm -w apps/api test       # integration, cần DB test (TEST_DATABASE_URL)
npm -w apps/web test       # unit
npx playwright test --project=desktop-chromium   # E2E — reset DB dev về dữ liệu demo!
```
Kết quả gần nhất: `docs/TEST_REPORT.md`.

## Production
Xem `docs/DEPLOYMENT.md` và `docs/BACKUP_RESTORE.md`.

## Tài liệu
APP_AUDIT · ARCHITECTURE · DATABASE · API · BUSINESS_RULES · OFFLINE_SYNC · FILE_STORAGE · IMAGE_PROCESSING · SECURITY · PWA_INSTALLATION · DEPLOYMENT · BACKUP_RESTORE · USER_GUIDE · TEST_REPORT · FEATURE_CHECKLIST (thư mục `docs/`).

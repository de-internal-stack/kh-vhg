# Báo cáo kiểm thử — 17/11/2026

Môi trường: Windows 10, Node 24.19, PostgreSQL 16 (cluster riêng cổng 55432), storage driver `fs`, Chromium (Playwright 1.65, headless). **Không** có thiết bị thật, Docker daemon không phản hồi, không chạy được S3 server cục bộ.

## Kết quả

| Bộ test | Lệnh | Kết quả |
|---|---|---|
| Typecheck API | `npm -w apps/api run typecheck` | ✅ 0 lỗi |
| Typecheck web | `npm -w apps/web run typecheck` | ✅ 0 lỗi |
| Build API (tsc → dist) + chạy thử `node dist/server.js` | | ✅ `/api/health` ok, OpenAPI 14 path |
| Build web (Vite + service worker) | `npm -w apps/web run build` | ✅ precache 11 file |
| API integration (Vitest + Fastify inject + PostgreSQL thật) | `npm -w apps/api test` | ✅ **29/29** |
| Client unit (Vitest + fake-indexeddb) | `npm -w apps/web test` | ✅ **12/12** |
| E2E (Playwright, Chromium, API + DB + PWA build thật) | `npx playwright test --project=desktop-chromium` | ✅ **9/9** |
| `docker compose config` | | ✅ hợp lệ |
| `sh -n` các script backup/restore | | ✅ |
| `npm audit --omit=dev` | | ⚠️ 3 cảnh báo cùng một gốc: deepmerge-ts < 8 trong Prisma CLI (không khai thác được, xem SECURITY.md) |

### Lỗi phát hiện nhờ test và đã sửa
1. Chip đồng bộ bị CSS prototype ẩn trên màn ≤ 640 px (E2E responsive) → luôn hiển thị.
2. Thứ tự script sau khi Vite build làm UI chạy trước bridge (smoke test) → bắt tay không phụ thuộc thứ tự.
3. Placeholder trong service worker bị thay nhầm trong comment → SW lỗi cú pháp (smoke test) → sửa.
4. Mã phiếu 25 bit ngẫu nhiên trùng trong 5.000 mã (unit test) → tăng lên 40 bit.
5. 32 lỗ hổng phụ thuộc (npm audit) → nâng fastify, plugin, AWS SDK, sharp 0.35, zod 4; chạy lại toàn bộ test.

## Test case bắt buộc §20.3 (ảnh offline) — `e2e/offline-photos.spec.ts`

| Bước | Kiểm tra | Kết quả |
|---|---|---|
| 1 | Đăng nhập QC, khởi tạo online, chờ "Đã đồng bộ", SW kiểm soát trang | ✅ |
| 2 | Ngắt mạng hoàn toàn (`context.setOffline`) | ✅ |
| 3–5 | Mở phiếu, thêm **10 ảnh** qua hộp chọn ảnh thật (1600–4000 px, có ảnh EXIF xoay) | ✅ |
| 6–7 | Preview, 10 ảnh tham chiếu trong phiếu, Blob trong IndexedDB, có mutation chờ, chip "Offline…" | ✅ |
| 8–11 | Tải lại trang khi vẫn offline (SW phục vụ app) → phiếu còn, **10 ảnh** còn, 10 thumbnail hiển thị từ IndexedDB | ✅ |
| — | Ảnh EXIF xoay → lưu đúng chiều dọc; cạnh dài ≤ 1920 | ✅ |
| 12 | Sửa offline: thêm ghi chú ảnh 1, xoá ảnh 10 | ✅ |
| 13–15 | Bật mạng → tự đồng bộ phiếu + tải ảnh | ✅ |
| 16–18 | 3 lần upload đầu bị ngắt kết nối; 1 lần server đã nhận nhưng mất phản hồi → retry tiếp tục | ✅ |
| 19 | Metadata trên server: 9 ảnh, `uploaded`, đúng `entityId` | ✅ (kiểm thêm bằng SQL: 9 dòng, 9 checksum khác nhau) |
| 20 | File thật trong storage, kích thước khớp metadata | ✅ (18 file = 9 ảnh + 9 thumbnail) |
| 21 | Liên kết ảnh ↔ phiếu đúng thứ tự, ghi chú đúng, ảnh bị xoá không còn | ✅ |
| — | QC khác dùng đúng UUID ảnh → 404 | ✅ |

Kết quả yêu cầu: không mất phiếu ✅ · không mất ảnh ✅ · không trùng phiếu ✅ · không trùng file khi retry ✅ · không liên kết sai ✅ · chỉ báo "Đã đồng bộ" khi ảnh lên hết ✅ · không nhập lại ✅.

## Các E2E khác
- Lead tạo & giao phiếu qua modal thật → QC nhận, nộp → Lead duyệt → server `approved` → QC thấy `approved`.
- Hai thiết bị sửa cùng trường NCR (một máy offline) → xung đột, server giữ bản đầu, người dùng chọn "Giữ bản của tôi" → server cập nhật.
- Gõ dở khi offline, tải lại → nội dung còn (autosave); đăng xuất bị cảnh báo khi còn dữ liệu chưa đồng bộ.
- Không tràn ngang ở 320/375/390/430/768 px trên 4 màn hình; mở được bảng Đồng bộ.

## API integration (29) — tóm tắt
Auth (sai mật khẩu, thiếu phiên, CSRF, hash scrypt, logout thu hồi) · Phạm vi pull theo vai trò, thông báo riêng tư, scopeKey đổi khi được giao việc · Quyền: QC không tạo/giao/duyệt, không đổi người nhận, không sửa phiếu người khác; Merchandiser chỉ theo dõi; trả lại cần lý do; approvedAt do server đóng dấu; chống giả mạo thông báo; chặn base64; FK PO · Idempotency; merge khác trường; xung đột cùng trường; sửa bản ghi đã xoá → xung đột; audit log · Ảnh: upload + bỏ EXIF/GPS + thumbnail + idempotent; chặn file giả/SVG/sai checksum; IDOR → 404; Merchandiser/QC ngoài phạm vi → 403; bản ghi chưa có → 409; ảnh bị gỡ → unreferenced · Admin: chỉ admin, mật khẩu yếu bị chặn, đổi vai trò thu hồi phiên · Health.

## Chưa kiểm thử (phải làm trước go-live)
| Hạng mục | Lý do |
|---|---|
| Thiết bị thật: Android Chrome, iPhone Safari, PWA standalone, camera, bàn phím, HEIC | Không có thiết bị; đã chạy mô phỏng viewport trên Chromium — **không** tương đương thiết bị thật |
| Driver S3 với server S3 thật (SeaweedFS/MinIO/AWS) | Không chạy được server S3 trên máy phát triển (MinIO ngừng phát hành bản OSS; tải binary khác bị chặn bởi chính sách) |
| Docker build, `docker compose up`, healthcheck, restart giữ dữ liệu | Docker daemon không phản hồi |
| Backup/restore thực tế | Phụ thuộc Docker |
| Firefox/WebKit | Chỉ chạy Chromium |
| Quyền bị thu hồi khi đang offline (end-to-end) | Đã test ở API (phiên bị thu hồi, scopeKey); chưa có E2E |
| Đo hiệu năng với dữ liệu lớn (hàng nghìn phiếu) | Chưa có dữ liệu lớn; commit() so sánh JSON toàn bộ bản ghi — cần đo |

## Chạy lại
```bash
# PostgreSQL test DB: postgresql://postgres@localhost:55432/vhgqc_test (TEST_DATABASE_URL để đổi)
npm -w apps/api test
npm -w apps/web test
npm -w apps/web run build && npx playwright test --project=desktop-chromium   # cần apps/api/.env (dev) — DB dev bị reset!
```

## Bổ sung 17/11/2026 (chiều) — chạy thật trên Docker
Môi trường: Docker Desktop 29.8 (Linux engine), stack `deploy/docker-compose.yml` với `APP_DOMAIN=localhost` (Caddy tự cấp chứng chỉ nội bộ), SeaweedFS 3.80 làm S3.

| Hạng mục | Kết quả |
|---|---|
| Build image API (778 MB) và proxy/PWA (19 MB) | ✅ (sửa 2 lỗi build, xem dưới) |
| `up`: postgres, s3, api (healthy), proxy | ✅ migration tự chạy, bucket tự tạo |
| HTTPS qua Caddy, header CSP/HSTS, `/api/health` → `storageDriver: s3` | ✅ |
| Seed admin trong container | ✅ |
| Smoke `deploy/scripts/smoke.mjs` qua HTTPS: tạo user/PO, giao phiếu, upload ảnh **lên S3 thật**, retry idempotent, đọc ảnh/thumbnail, QC khác → 404, ẩn danh → 401, `sw.js` no-cache | ✅ 13/13 |
| `docker compose down` + `up` (giữ volume): dữ liệu + ảnh còn nguyên | ✅ |
| `backup.sh`: DB dump + 2 object + manifest + checksum | ✅ |
| Diễn tập khôi phục: `down -v` (xoá sạch) → `restore.sh` → `verify-restore.sh` | ✅ 1 phiếu, 1 ảnh, 0 object thiếu |

Lỗi phát hiện & đã sửa:
1. `.dockerignore` có `**/storage` loại nhầm mã nguồn `src/storage` → build lỗi. Sửa thành `apps/api/storage`.
2. `Dockerfile.api` copy `apps/api/node_modules` không tồn tại (npm workspaces hoist) → bỏ.
3. Script backup/restore chạy trong Git Bash (Windows) bị đổi đường dẫn container → thêm `MSYS_NO_PATHCONV=1` (vô hại trên Linux).
4. Docker Compose v2.40 dùng "bake" đòi cờ `--allow` → compose đặt tên image cố định; build bằng `docker build` (xem DEPLOYMENT.md).

Còn lại chưa test: **thiết bị thật** (iPhone/Android, camera, HEIC, PWA cài đặt), Firefox/WebKit, tải lớn.

## Đối chiếu chức năng theo vai trò: prototype ↔ app (17/11/2026)
Cùng dữ liệu demo, tự động trên trình duyệt (`tools/role-parity.mjs`, `tools/scope-parity.mjs`) cho admin1, lead1, qc1, qc2, qc4, mer1:
menu, tiêu đề + nút của **mọi trang**, nút trong panel chi tiết của **mọi phiếu/NCR/PO mà vai trò đó thấy**, danh sách phiếu được sửa (`canEditTask`), và phạm vi dữ liệu (`visInspections/visNCRs/visPOs`, lệnh đóng container, thông báo).

| Vai trò | Kết quả |
|---|---|
| Lead | Khớp 100% |
| Admin | Khớp, trừ trang Cài đặt: "Reset demo data" → quản lý tài khoản (có chủ đích) |
| QC (3 tài khoản) | Khớp phạm vi dữ liệu; khác 1 điểm ở panel PO (dưới) |
| Merchandiser | Như QC |

Khác biệt còn lại (có chủ đích):
1. **Panel chi tiết PO**: prototype liệt kê *mọi* phiếu của PO (kể cả phiếu giao cho QC khác) cho QC/Merchandiser — trái với `myScope()` của chính prototype. App chỉ hiện phiếu trong phạm vi người dùng. Cần xác nhận nghiệp vụ nếu muốn QC thấy phiếu của người khác.
2. **CAPA**: app chỉ gửi xuống máy QC/Merchandiser CAPA của NCR họ được xem (không có màn hình nào của 2 vai trò này hiển thị CAPA khác) — không khác trên giao diện.

Hành động thật qua UI, server phải chấp nhận hết (`e2e/roles.spec.ts`, 4 test ✅):
- Lead: tạo & giao phiếu, giao lại, trả lại (có lý do), duyệt ngoại lệ khi còn NCR mở, đổi trạng thái NCR, tạo/đóng CAPA, tạo lệnh đóng container, duyệt ngoại lệ xuất hàng, theo dõi, đọc thông báo.
- QC: bắt đầu, lưu nháp, đánh lỗi → tạo NCR (Lead nhận thông báo), theo dõi, đọc thông báo, nộp phiếu; làm checklist & hoàn thành lệnh đóng container được giao.
- Merchandiser: chỉ xem; theo dõi; đọc thông báo.

Lỗi tìm được & đã sửa:
- Chip đồng bộ báo "Đã đồng bộ" **trước** lần đồng bộ đầu tiên → nay hiện "Đang tải dữ liệu…/Chưa đồng bộ".
- Ảnh được NCR dùng lại (tạo NCR từ tiêu chí lỗi) không xem được bởi người chỉ thấy NCR → server cho phép xem qua NCR có quyền (test API mới).

Tổng: API 30/30 · web unit 12/12 · E2E 13/13.

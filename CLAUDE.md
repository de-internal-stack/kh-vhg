# CLAUDE.md — hướng dẫn cho agent làm việc trên repo này

## Bối cảnh
PWA offline-first cho QC. UI nghiệp vụ là prototype đã được duyệt, giữ nguyên trong `apps/web/public/legacy/app.js` (script cổ điển, hàm global, `onclick` inline). Mọi lớp mới viết TypeScript trong `apps/web/src` và nối với UI qua `window.__vhg` (`apps/web/src/main.ts`).

## Quy tắc
- **Không** đổi nghiệp vụ/biểu mẫu trong `legacy/app.js` nếu không được yêu cầu. Khi sửa, giữ `esc()` cho mọi dữ liệu người dùng chèn vào HTML.
- CSP Production **không** cho inline script. Thuộc tính `on*=""` chỉ được là lời gọi hàm thuần: `fn('id',1,this.value)` / `event.stopPropagation();fn(...)` (chạy qua `src/core/inline-handlers.ts`). Logic (if, gán, setTimeout, arrow…) phải đưa vào hàm có tên. Không đưa dữ liệu tự do vào chuỗi JS trong `onclick` — dùng `data-*` + `this.dataset.x`. Không dùng `<script>` inline.
- Quyền đọc bản ghi khi push dùng chung `canViewRecord()` (`sync/pull.ts`) với luồng pull — sửa phạm vi xem ở một chỗ.
- UI chỉ được ghi dữ liệu bằng cách sửa object trong `DB` rồi gọi `saveDB()`. Không ghi IndexedDB/localStorage trực tiếp từ UI.
- Ảnh: chỉ qua `pickPhotos(cb)`; URL dạng `/files/<uuid>/full`. Không bao giờ lưu base64 (server từ chối).
- Mã bản ghi mới: `window.__vhg.newId(prefix)`.
- Mọi quy tắc quyền/trạng thái phải có ở **server** (`apps/api/src/sync/rules.ts`) và test trong `apps/api/test/api.test.ts`.
- Thêm cột vào bảng đồng bộ: cập nhật `prisma/schema.prisma` + migration SQL mới (chỉ bổ sung) + `sync/collections.ts`.
- Đổi schema IndexedDB: thêm `version(n+1)` trong `core/localdb.ts`, không xoá store.
- Không cache `/api/*` trong service worker. Bump build tự động qua `vite.config.ts`.

## Lệnh
```bash
npm -w apps/api run typecheck && npm -w apps/api test
npm -w apps/web run typecheck && npm -w apps/web test && npm -w apps/web run build
# E2E: global-setup chạy reset-demo (TRUNCATE mọi bảng) lên DB trong DATABASE_URL — LUÔN chỉ định DB test
# ngay trong cùng lệnh, nếu không DB dev `vhgqc` (apps/api/.env) sẽ bị xoá. Chạy `prisma migrate deploy` cho DB đó trước.
DATABASE_URL=postgresql://postgres@localhost:55432/vhgqc_qa npx playwright test
```
Dev DB cục bộ của máy phát triển: PostgreSQL 16 cluster riêng ở `.devdata/pg`, cổng 55432 (`pg_ctl -D .devdata/pg -o "-p 55432" start`).

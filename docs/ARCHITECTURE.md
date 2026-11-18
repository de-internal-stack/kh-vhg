# Kiến trúc

```
 Trình duyệt / PWA (điện thoại, máy tính)                    Máy chủ (Docker Compose)
┌───────────────────────────────────────────┐   HTTPS   ┌──────────────────────────────────┐
│ UI nghiệp vụ (public/legacy/app.js)        │  ───────▶ │ Caddy: TLS, CSP, file tĩnh PWA    │
│   ↕ window.__vhg (bridge)                  │           │   /api/*, /files/* → api:3000     │
│ src/core (TypeScript)                      │           ├──────────────────────────────────┤
│   store.ts   – DB trong RAM ↔ IndexedDB    │           │ API Fastify (TypeScript)          │
│   sync.ts    – outbox, push/pull, retry    │           │   auth · sync push/pull · files   │
│   attachments/image – xử lý & lưu Blob     │           │   admin · audit · OpenAPI         │
│   auth.ts    – phiên online/offline        │           ├─────────────┬────────────────────┤
│ IndexedDB vhgqc-u-<userId> (Dexie)         │           │ PostgreSQL  │ S3 (SeaweedFS/S3)  │
│ Service worker: app shell + /files/*       │           │ metadata    │ ảnh + thumbnail    │
└───────────────────────────────────────────┘           └─────────────┴────────────────────┘
```

## Thành phần

| Thư mục | Vai trò |
|---|---|
| `apps/api/src/auth` | Đăng nhập (scrypt), phiên cookie HttpOnly lưu hash trong `sessions`, CSRF guard |
| `apps/api/src/sync` | `collections.ts` (whitelist bảng/cột), `rules.ts` (quyền + máy trạng thái), `push.ts` (idempotent, version, merge, conflict), `pull.ts` (change feed theo phạm vi) |
| `apps/api/src/attachments` | Upload idempotent, kiểm tra nội dung ảnh (sharp), bỏ EXIF, thumbnail, phát file có kiểm quyền |
| `apps/api/src/storage` | Interface `ObjectStorage` + driver `s3` (MinIO/SeaweedFS/AWS/GCS/R2) và `fs` |
| `apps/api/src/admin` | Tài khoản, vai trò, PO (nguồn PO), audit |
| `apps/web/public/legacy/app.js` | UI nghiệp vụ của prototype (màn hình, biểu mẫu, quy trình) — chỉ sửa ở điểm nối dữ liệu |
| `apps/web/src/core` | Lớp dữ liệu/đồng bộ/ảnh/xác thực mới |
| `apps/web/src/ui` | Thành phần UI mới: chọn & xem ảnh, đồng bộ, đăng xuất, cài đặt, sao lưu |
| `apps/web/src/sw/sw.js` | Service worker (precache có version, điều hướng offline, phục vụ ảnh từ IndexedDB) |

## Vì sao giữ UI prototype (không chuyển React)

Prototype chứa toàn bộ nghiệp vụ đã được khách hàng duyệt (8 loại phiếu, biểu mẫu BM-VHGLF-02, tính KL/ΔE, NCR/CAPA, đóng container, ngoại lệ giao hàng…). Viết lại sang React sẽ là một dự án riêng với rủi ro sai lệch nghiệp vụ. Vì vậy:

1. UI được giữ nguyên và chuyển thành script cổ điển `public/legacy/app.js`; mọi chỗ chạm dữ liệu (`loadDB/saveDB`, đăng nhập, sinh mã, chọn ảnh, cài đặt) được thay bằng lời gọi `window.__vhg`.
2. Phần mới viết bằng TypeScript strict, có test.
3. Lộ trình: tách dần từng màn hình sang module (khi cần sửa nghiệp vụ màn hình đó), bỏ `onclick` inline để siết CSP.

## Luồng dữ liệu

1. UI sửa object trong `DB` rồi gọi `saveDB()` (hoặc autosave sau khi gõ).
2. `Store.commit()` so sánh từng bản ghi với snapshot; ghi bản ghi + mutation vào IndexedDB trong **một transaction**.
3. `SyncEngine` đẩy outbox → upload ảnh → kéo thay đổi; kết quả server được áp lại vào `DB`.
4. Ảnh: xử lý → Blob vào IndexedDB → chỉ sau đó URL `/files/<uuid>/full` mới được gắn vào bản ghi.

Chi tiết: `OFFLINE_SYNC.md`, `FILE_STORAGE.md`, `IMAGE_PROCESSING.md`, `DATABASE.md`.

## Tech stack thực tế

| | |
|---|---|
| Frontend | Vite 6 · TypeScript 5.7 · Dexie 4 (IndexedDB) · service worker tự viết · UI prototype (HTML/CSS/JS) |
| Backend | Node.js 22 LTS (dev: 24) · Fastify 5 · Prisma 6 · PostgreSQL 16 · Zod · sharp · AWS SDK v3 (S3) · OpenAPI (`/api/docs`) |
| Hạ tầng | Docker Compose: Caddy 2 (HTTPS tự động), API, PostgreSQL, SeaweedFS (S3) |
| Test | Vitest (API integration + client unit), Playwright (E2E trình duyệt thật) |

Không dùng: React/Tailwind/TanStack (UI prototype giữ nguyên), Redis/BullMQ (chưa cần — không có tác vụ nền nặng).

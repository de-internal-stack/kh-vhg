# APP AUDIT — VHG QC (prototype `vhg-qc.html` → production)

Ngày audit: 17/11/2026 · Nguồn: `d:\_app_qc_vhg\vhg-qc.html` (4.796 dòng, 449 KB, một file HTML/CSS/JS thuần).

## 1. Hiện trạng trước khi sửa

| Hạng mục | Hiện trạng prototype |
|---|---|
| Kiến trúc | Một file HTML: ~1.340 dòng CSS + ~3.350 dòng JS, nhiều lớp "monkey-patch" (`const _x = fn; window.fn = …`). |
| Dữ liệu | Toàn bộ nghiệp vụ trong một object `DB`, lưu `localStorage['vhg-qc-web-v1']`. |
| Master data | `USERS`, `POS`, `PO_LINES` hardcode trong JS, bị `portData()` ghi đè thêm. |
| Đăng nhập | Chọn vai trò, không mật khẩu. Phiên giữ trong `sessionStorage`. |
| Ảnh | `FileReader` → canvas → **base64 JPEG 0.68** nhét vào `DB` → localStorage (giới hạn ~5 MB). |
| Backend | Không có. Nút "Đã đồng bộ" là nhãn tĩnh. |
| Offline | Tự nhiên "offline" vì không có server; không có đồng bộ, không có service worker thật (đăng ký `sw.js` cũ). |
| Mã phiếu | `'INS-'+Date.now().slice(-5)` → trùng khi nhiều máy tạo cùng lúc. |

## 2. Danh sách vấn đề

Mức độ: **P0** mất dữ liệu/bảo mật/không dùng được · **P1** nghiệp vụ quan trọng lỗi · **P2** hiệu năng/UX · **P3** cải tiến.
Trạng thái: TODO · IN_PROGRESS · IMPLEMENTED · TESTED · BLOCKED.

| ID | Mô tả | Nguyên nhân | Ảnh hưởng | Ưu tiên | Phương án | File/module | Trạng thái |
|---|---|---|---|---|---|---|---|
| A-01 | Không có backend; dữ liệu chỉ ở một trình duyệt | Prototype | Không dùng được nhiều người | P0 | Fastify + PostgreSQL + Prisma, REST `/api/v1` | `apps/api` | TESTED |
| A-02 | Đăng nhập giả (chọn vai trò) | Prototype | Ai cũng là Admin | P0 | Tài khoản + mật khẩu scrypt, phiên cookie HttpOnly, thu hồi phiên | `apps/api/src/auth`, `apps/web/src/core/auth.ts` | TESTED |
| A-03 | Phân quyền chỉ ở client (`can()`, `myScope()`) | Prototype | Sửa/xem dữ liệu ngoài quyền | P0 | Kiểm tra quyền + phạm vi dữ liệu tại server cho mọi mutation, pull và file | `sync/rules.ts`, `sync/pull.ts`, `attachments/access.ts` | TESTED |
| A-04 | Ảnh base64 trong localStorage (~5 MB) | Prototype | Đầy bộ nhớ sau vài chục ảnh → **mất dữ liệu** | P0 | Blob trong IndexedDB; server lưu Object Storage, DB chỉ metadata | `core/attachments.ts`, `attachments/*` | TESTED |
| A-05 | Không có đồng bộ, nhãn "Đã đồng bộ" giả | Prototype | Báo sai trạng thái | P0 | Sync engine thật (outbox, push/pull, retry, conflict) + chip trạng thái thật | `core/sync.ts`, `ui/sync-ui.ts` | TESTED |
| A-06 | Mã phiếu theo `Date.now()` 5 số cuối | Thiết kế | Trùng mã khi nhiều máy offline | P0 | Mã `INS-yymmdd-XXXXXXXX` ngẫu nhiên 40 bit + unique key server | `core/ids.ts` | TESTED |
| A-07 | Nhập form không tự lưu; mất khi reload/mở camera | Chỉ lưu khi bấm nút | Mất dữ liệu đang nhập | P0 | Autosave 0,8 s sau mỗi `input/change` + khi `pagehide`/ẩn tab/trước khi mở camera | `main.ts`, `ui/photos.ts` | TESTED |
| A-08 | Dữ liệu nghiệp vụ hardcode (USERS/POS/PO lines, demo NCR/CAPA tiêm vào DB) | Prototype | Không dùng được dữ liệu thật | P1 | Master data từ server; demo chỉ nạp bằng seed khi `SEED_DEMO=true` | `legacy/app.js`, `scripts/seed.ts` | TESTED |
| A-09 | Nút "Reset demo data", nút "EN" không chức năng | Prototype | Nút giả / nguy hiểm | P1 | Bỏ; trang Cài đặt thành quản lý tài khoản thật | `ui/settings.ts`, `index.html` | IMPLEMENTED |
| A-10 | Không có quản lý tài khoản/vai trò | Thiếu | Không vận hành được | P1 | API + màn hình admin: tạo, đổi vai trò, khoá, đặt lại mật khẩu | `admin/routes.ts`, `ui/settings.ts` | TESTED |
| A-11 | Upload ảnh: chỉ camera (`capture`), tối đa 8 ảnh, nén 0.68/1100px | Prototype | Android không chọn được ảnh thư viện; ảnh chữ nhỏ mất chi tiết | P1 | Chọn camera **hoặc** thư viện, 20 ảnh/lần, 1920px/q0.82, chế độ "chất lượng cao" 4096px/q0.92, kéo-thả, dán | `ui/photos.ts`, `core/image.ts` | TESTED (desktop), IMPLEMENTED (thiết bị thật chưa test) |
| A-12 | Không có audit log | Thiếu | Không truy vết | P1 | `audit_logs` cho mọi thay đổi nghiệp vụ, đăng nhập, upload, xử lý xung đột | `audit.ts` | TESTED |
| A-13 | Không có xử lý xung đột nhiều thiết bị | Thiếu | Ghi đè âm thầm | P1 | Version + field-level merge; xung đột lưu lại, UI so sánh & chọn | `sync/push.ts`, `ui/sync-ui.ts` | TESTED |
| A-14 | Chip trạng thái đồng bộ bị ẩn trên điện thoại (CSS `display:none` < 640 px) | CSS prototype | QC không biết mình đang offline | P1 | Luôn hiển thị, dạng gọn | `styles/app.css` | TESTED |
| A-15 | Google Fonts (CDN) | Prototype | Phụ thuộc mạng | P2 | Bỏ; dùng font hệ thống | `index.html` | IMPLEMENTED |
| A-16 | Ảnh trong danh sách dùng ảnh gốc | Prototype | Chậm, tốn RAM điện thoại | P2 | Thumbnail 360 px + `loading=lazy`; ảnh lớn chỉ khi xem chi tiết | `legacy/app.js`, `sw.js` | TESTED |
| A-17 | Không có ghi chú/ thay ảnh / zoom | Thiếu | Khó dùng ảnh làm bằng chứng | P2 | Trình xem ảnh: zoom, ghi chú, thay ảnh, trạng thái đồng bộ từng ảnh | `ui/photos.ts` | IMPLEMENTED |
| A-18 | Đăng xuất không kiểm tra dữ liệu chưa đồng bộ | Thiếu | Mất dữ liệu khi đổi người dùng | P1 | Cảnh báo, đồng bộ ngay, xuất sao lưu; dữ liệu tách theo DB riêng từng user | `ui/logout.ts`, `core/localdb.ts` | TESTED |
| A-19 | CSP phải cho phép `unsafe-inline` | UI prototype dùng `onclick="…"` khắp nơi | Giảm lớp phòng thủ XSS | P2 | Tạm chấp nhận (mọi dữ liệu người dùng qua `esc()`); lộ trình: chuyển dần sang event delegation | `deploy/Caddyfile` | TODO (rủi ro đã ghi nhận) |
| A-20 | Công thức/biểu mẫu (BM-VHGLF-02, KL, ΔE…) chỉ tính ở client | Prototype | Server không xác minh lại kết quả tính | P2 | Server kiểm soát trạng thái/quyền/tham chiếu; port công thức sang server là việc tiếp theo | `sync/rules.ts` | TODO |
| A-21 | Kiến trúc UI một file JS lớn, nhiều monkey-patch | Prototype | Khó bảo trì | P3 | Giữ nguyên để bảo toàn nghiệp vụ; lớp mới (TS) tách module; refactor dần theo màn hình | `public/legacy/app.js` | TODO (có kế hoạch) |
| A-22 | Báo cáo in/PDF qua `window.open` + `document.write` | Prototype | Ảnh chỉ có trên máy có thể không hiện trong cửa sổ in khi offline | P3 | Online in đầy đủ; ghi chú trong hướng dẫn | `legacy/app.js` | TODO |
| A-23 | MinIO bản mã nguồn mở đã ngừng phát hành/bảo trì (dl.min.io trả 410) | Bên thứ ba | Rủi ro bảo mật nếu dùng | P1 | Dùng SeaweedFS (S3-compatible) hoặc S3 managed; code chỉ phụ thuộc S3 API | `deploy/docker-compose.yml` | TESTED |

## 3. Quyết định kiến trúc chính

- **Giữ UI prototype, thay toàn bộ lớp dữ liệu.** UI (3.350 dòng, nhiều biểu mẫu BM-VHGLF-02 phức tạp) đã được duyệt về nghiệp vụ; viết lại sang React có rủi ro sai lệch nghiệp vụ cao. Toàn bộ chức năng mới (lưu trữ, đồng bộ, ảnh, xác thực, PWA) viết bằng TypeScript module tách biệt, nối với UI qua `window.__vhg`. Đây là lệch so với stack React đề xuất — có chủ đích, xem `ARCHITECTURE.md`.
- **Prompt cũ (`PROMPT-giao-viec-dev-claude.md`) yêu cầu "không làm offline", NestJS, BullMQ, Web Push.** Prompt hiện tại (master prompt) yêu cầu offline-first và ưu tiên Fastify — làm theo prompt hiện tại. Web Push, xuất Excel/Word theo mẫu KH và tích hợp Base Service (nguồn PO) **chưa làm** — xem FEATURE_CHECKLIST.

# 08 — Fix Plan

> Theo quy trình, QA **chưa sửa mã ứng dụng**. Các thay đổi dưới đây cần chủ dự án phê duyệt, vì BUG-01 động vào `legacy/app.js` (CLAUDE.md: không đổi khi chưa được yêu cầu) và BUG-02/03 động vào quy tắc phân quyền.

| Ưu tiên | Bug | Việc cần làm | File | Ước lượng | Test chứng minh |
|---|---|---|---|---|---|
| 1 | BUG-01 (P0) | Bọc `esc()` cho mọi `${…}` chứa dữ liệu (NCR, checklist, PO, user, CAPA, container, thông báo…). Thêm script lint chặn `${x.y}` thô trong template HTML | `apps/web/public/legacy/app.js` (~151 vị trí) | 0,5–1 ngày | `e2e/qa-audit.spec.ts` QA-UI-XSS-01 phải PASS; mở rộng payload cho PO (webhook), ghi chú checklist, tên user |
| 2 | BUG-02 (P1) | Khi push NCR/CAPA: mọi URL `/files/<id>` **mới thêm** phải có `canViewEntity(user, att.entityType, att.entityId) = ok`. Hoặc `viaReferencingNcr` chỉ chấp nhận NCR có `insp_id = att.entity_id` | `sync/rules.ts`, `sync/push.ts`, `attachments/routes.ts:28` | 0,5 ngày | probe QA-ATT-06 + test mới trong `api.test.ts` |
| 3 | BUG-03 (P2) | Upsert lên bản ghi `deleted_at IS NOT NULL` → `conflict *deleted*` (hoặc chỉ cho `isOps`) | `sync/push.ts:82-90` | 2 giờ | QA-PUSH-21 |
| 4 | BUG-04 (P2) | Bỏ `?token=` (hoặc redact query trong serializer logger); xoay vòng `BASE_WEBHOOK_SECRET` | `webhooks/routes.ts:26`, `app.ts:26` | 1 giờ | grep log sau khi gọi webhook |
| 5 | BUG-05 (P2) | Chạy `npm -w apps/api run prisma:migrate` trên DB dev. Health/startup kiểm tra migration mới nhất đã áp | `app.ts` health, `server.ts` | 2 giờ | QA-DB-01 |
| 6 | BUG-06 (P3) | Nếu `processedMutation.userId ≠ user.id` → `rejected` | `sync/push.ts:78` | 30 phút | QA-IDEM-02 |
| 7 | BUG-07/08 (P3) | Validate ngày có thật (`etd`, `dueDate`, `submittedAt`) | `admin/routes.ts:41`, `rules.ts` | 1 giờ | QA-ADM-06, QA-PUSH-12 |
| 8 | BUG-09 (P3) | Chỉ đăng ký Swagger khi `NODE_ENV !== 'production'` hoặc yêu cầu admin | `app.ts:47` | 15 phút | QA-MISC-05 |
| 9 | BUG-11 (P3) | Rate-limit thêm theo username (ví dụ 20 lần sai/giờ); `TRUST_PROXY` = IP mạng Docker | `auth/routes.ts`, `.env` | 2 giờ | QA-SEC-RL-02 |
| 10 | BUG-10 (P3) | Theo dõi bản vá Prisma; nâng cấp khi có bản 6.x đã vá | `package.json` | — | `npm audit` |

## Việc không phải lỗi nhưng nên làm trước go-live
- **Đưa mã nguồn vào git** (hiện không có version control): cần cho rollback, review và truy vết kết quả QA.
- Chạy lại diễn tập backup/restore và dựng stack Docker trên server mới (QA-REL-02).
- Lấy Expected Result công thức biểu mẫu từ khách hàng để kiểm QA-BL-01. Cân nhắc tính lại công thức ở server.
- Test trên thiết bị thật iOS/Android (camera, cài PWA, offline), Safari, Firefox.
- Chạy axe-core cho toàn bộ màn hình (WCAG 2.2 AA).

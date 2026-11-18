# 05 — Bug Report

Môi trường chung: Windows 10, Node 24.19, PostgreSQL 16 (`vhgqc_qa`, bản sao DB dev), API dev :3000, `vite preview` :4173, Chromium/Playwright 1.65. Ngày: 2026-11-18. Tài khoản demo theo seed.

| ID | Mức | Module | Tên lỗi | Retest |
|---|---|---|---|---|
| BUG-01 | **P0** | Web UI (legacy) | Stored XSS: dữ liệu người dùng (mô tả NCR, ghi chú checklist, PO…) chèn vào HTML không escape, và script **thực thi được** | **Fixed — Retest PASS** (2026-11-18) |
| BUG-02 | **P1** | Attachments | IDOR ảnh: QC xem được ảnh của phiếu không thuộc phạm vi bằng cách tạo NCR của mình chứa URL ảnh đó | **Fixed — Retest PASS** |
| BUG-03 | P2 | Sync push | NCR đã bị Lead xoá có thể bị QC tạo lại (cùng mã) | **Fixed — Retest PASS** |
| BUG-12 | **P1** | Sync push | Đọc dữ liệu ngoài phạm vi qua conflict: `serverData` được trả về **trước** khi kiểm quyền (phát hiện bởi phiên security audit, VULN trong `docs/security/02_VULNERABILITY_REGISTER.md`; QA xác minh 2026-11-18) | Open |
| BUG-13 | **P1** | Sync rules | Bất kỳ user nào tự thêm mình vào `followers` của phiếu bất kỳ → có quyền đọc phiếu đó (leo thang phạm vi). Nguồn như trên; QA xác minh | Open |
| BUG-04 | P2 | Integration/Logging | Token webhook gửi qua `?token=` bị ghi nguyên văn vào access log | Open |
| BUG-05 | P2 | DB / Health | DB dev thiếu migration → `/sync/pull` lỗi 500 trong khi `/api/health` vẫn báo `ok` | Open |
| BUG-06 | P3 | Sync push | Kết quả idempotency (`processed_mutations`) không gắn với người dùng → người khác gửi lại cùng `mutationId` nhận được dữ liệu bản ghi | Open |
| BUG-07 | P3 | Admin PO | Ngày ETD không tồn tại (`2026-02-31`) được chấp nhận và tự đổi thành `2026-03-03` | Open |
| BUG-08 | P3 | Sync push | `dueDate` sai định dạng được lưu trong payload còn cột `due_date` = NULL → dữ liệu không nhất quán | Open |
| BUG-09 | P3 | Security config | Swagger `/api/docs` công khai ở production (17 endpoint) | Open |
| BUG-10 | P3 | Dependencies | `npm audit`: 3 lỗ hổng high trong Prisma CLI (deepmerge-ts, GHSA-ggr8-5vv4-36mx) | Open |
| BUG-11 | P3 | Auth | Không có khoá theo tài khoản; giới hạn đăng nhập chỉ theo IP, và vượt được bằng `X-Forwarded-For` nếu API bị lộ không qua Caddy | Open |

---

### BUG-01 — Stored XSS trong UI legacy · **P0**
- **Điều kiện**: Một QC (hoặc nguồn PO từ webhook) nhập chuỗi có HTML; Lead/Admin mở danh sách NCR, chi tiết phiếu, PO…
- **Steps**:
  1. Đăng nhập `qc1`, đẩy NCR có `desc` = `<img src=x onerror="window.__xss=(window.__xss||0)+1">` (qua UI hoặc `POST /api/v1/sync/push`).
  2. Đăng nhập `lead1` trên trình duyệt, chờ đồng bộ, mở menu **Vấn đề / NCR**.
- **Expected**: Chuỗi hiển thị như văn bản, không chạy script.
- **Actual**: `window.__xss = 3`. Handler `onerror` chạy 3 lần trong phiên của Lead. Test `QA-UI-XSS-01` FAIL. Ảnh chụp: `evidence/xss-ncr-list-lead.png`.
- **Root cause**: `legacy/app.js` có khoảng 151 chỗ chèn `${obj.field}` thô vào template `innerHTML`, so với 143 chỗ dùng `esc()`. Ví dụ: `apps/web/public/legacy/app.js:727` (`item.note`), `:826-829` (`n.poId`, `n.checkpointLabel`, `n.desc`), `:869`, `:891`, `:1585` (`n.desc`), `:425/445/552/590/1274` (`po.product/factory/buyer`, dữ liệu từ webhook). CSP của Caddy cho phép `script-src 'unsafe-inline'`, nên inline event handler vẫn chạy (`deploy/Caddyfile`).
- **Tác động**: QC có thể chiếm phiên Lead/Admin, duyệt phiếu thay họ, đọc toàn bộ dữ liệu offline, tạo user admin qua API. Cookie là HttpOnly nhưng script vẫn gọi được API cùng origin.
- **Đề xuất**: Bọc `esc()` cho **mọi** trường dữ liệu trong `legacy/app.js`. Thêm test lint (regex chặn `${x.y}` thô trong template HTML) và E2E `QA-UI-XSS-01` vào CI. Về lâu dài, bỏ `onclick` inline để gỡ `'unsafe-inline'` khỏi CSP.

### BUG-02 — IDOR ảnh qua NCR tự tạo · **P1**
- **Steps**: (1) `qc1` upload ảnh vào phiếu của mình → `attId`. (2) `qc2` (không có quyền xem phiếu đó) đẩy NCR của chính mình với `photos: ["/files/<attId>/full"]` → `applied`. (3) `qc2` gọi `GET /files/<attId>/full`.
- **Expected**: 404. **Actual**: **200** và tải được ảnh (`QA-ATT-06`). Nếu không có bước 2 thì trả 404 đúng (`QA-ATT-05`).
- **Root cause**: `apps/api/src/attachments/routes.ts:28` `viaReferencingNcr()` cho xem mọi ảnh mà **bất kỳ NCR nào user xem được** có nhắc tới URL. `sync/rules.ts:92` `checkNcr` không kiểm tra rằng ảnh được tham chiếu thuộc bản ghi mà người tạo NCR đã có quyền xem.
- **Điều kiện khai thác**: Cần biết UUID ảnh. UUID này lộ trong payload các phiếu user từng được xem (ví dụ phiếu đã bị giao lại cho người khác) hoặc qua chia sẻ link.
- **Đề xuất**: Khi push NCR, mọi `/files/<id>` mới được thêm vào phải thuộc bản ghi mà user `canViewEntity`. Hoặc `viaReferencingNcr` chỉ chấp nhận NCR có `insp_id` trùng với `entity_id` của ảnh. Thêm test hồi quy.

### BUG-03 — Tạo lại NCR đã bị xoá · P2
- **Steps**: QC tạo NCR `X` → Lead `delete` `X` (applied, v2) → QC `upsert X` với `baseVersion=2`, `status=open`, `createdBy=qc1`.
- **Expected**: rejected (bản ghi đã bị Lead xoá). **Actual**: `applied`, NCR xuất hiện lại (`QA-PUSH-21`).
- **Root cause**: `apps/api/src/sync/push.ts:82` coi bản ghi đã xoá là `before = null`, nên `rules.ts:102` xử lý như tạo mới. Test sẵn có chỉ kiểm trường hợp `baseVersion` cũ (conflict).
- **Đề xuất**: Upsert lên bản ghi có `deleted_at` chỉ cho phép với `isOps`, hoặc trả về `conflict` `*deleted*` bất kể baseVersion.

### BUG-12 — Lộ dữ liệu qua phản hồi conflict · P1
- **Steps**: `qc2` (không được giao, không theo dõi `INS-006`) push `inspections/INS-006` với `baseVersion: 0`, `fields: ['notes']`.
- **Expected**: `rejected forbidden`, không trả dữ liệu. **Actual**: `status: conflict` kèm `serverData` đầy đủ (id, poId, type, photos, status, dueDate, history, createdBy…) (`evidence/verify-peer-vulns.log`, script `tools/qa/verify-peer-vulns.mjs`).
- **Root cause**: `apps/api/src/sync/push.ts` khối "conflict detection" chạy và trả `serverData` trước `authorizeMutation`. API probe QA-PUSH-03 không phát hiện vì gửi đúng `baseVersion` nên đi thẳng tới bước kiểm quyền.
- **Đề xuất**: Kiểm quyền xem (scope) trước khi trả conflict. Nếu user không xem được bản ghi thì trả `rejected forbidden` và không kèm dữ liệu.

### BUG-13 — Tự theo dõi để mở rộng phạm vi đọc · P1
- **Steps**: tiếp theo trên, `qc2` push `followers: ['qc2']` lên `INS-006` → `applied`; pull sau đó có `INS-006`.
- **Root cause**: `apps/api/src/sync/rules.ts` nhánh "Followers / other viewers: may only change the follower list" không yêu cầu user vốn đã nằm trong phạm vi bản ghi (tương tự với NCR).
- **Đề xuất**: Chỉ người đã thấy bản ghi (hoặc Lead/Admin) được đổi followers; người không phải Lead/Admin chỉ được thêm/bớt **chính mình**. Cần nghiệp vụ xác nhận: Merchandiser "tự theo dõi" PO/phiếu bằng cách nào nếu chưa thấy phiếu?

### BUG-04 — Token webhook lộ trong log · P2
- **Steps**: `POST /api/v1/webhooks/base-service/po?token=<secret>`.
- **Actual**: log JSON chứa `"url":"/api/v1/webhooks/base-service/po?token=x"` (`evidence/api-qa-server.log`). Ai đọc được log (docker logs, công cụ thu log) sẽ có secret.
- **Root cause**: `webhooks/routes.ts:26` chấp nhận `q.token`. `app.ts:26` chỉ redact header, không redact query.
- **Đề xuất**: Bỏ hỗ trợ `?token=` nếu Base Service gửi được header. Nếu không, thêm serializer `req.url` để che `token=`. Xoay vòng secret nếu đã từng dùng query.

### BUG-05 — Schema lệch, health vẫn "ok" · P2
- **Steps**: API dev trỏ vào `vhgqc` → đăng nhập → `GET /sync/pull`.
- **Actual**: 500 `column p.custom_fields does not exist`; `prisma migrate status`: chưa áp `20261118090000_po_custom_fields`; `/api/health` = 200 `ok`.
- **Tác động**: Trên DB dev, ứng dụng không đồng bộ được (mọi client đều lỗi), nhưng giám sát vẫn báo xanh. Production ít rủi ro hơn vì container chạy `migrate deploy` trước khi start (`deploy/Dockerfile.api:34`).
- **Đề xuất**: Chạy `npm -w apps/api run prisma:migrate` cho DB dev. Health check nên kiểm tra migration mới nhất đã áp, ví dụ so `_prisma_migrations` với thư mục migrations khi khởi động.

### BUG-06 — Idempotency không gắn user · P3
- `push.ts:78`: `processedMutation.findUnique({ mutationId })` trả nguyên kết quả cũ (gồm `data`) cho **bất kỳ** user nào gửi cùng `mutationId`. `QA-IDEM-02`: `qc2` nhận được ghi chú trên phiếu của `qc1`. Khó khai thác vì `mutationId` là UUIDv4 sinh ở client. **Fix**: điều kiện thêm `userId = user.id`; nếu khác user thì `rejected`.

### BUG-07 — Ngày ETD không hợp lệ được chấp nhận · P3
- `PUT /admin/pos/QA-PO-2` với `etd: "2026-02-31"` → 200, lưu `2026-03-03` (`QA-ADM-06`). Root cause: `admin/routes.ts:41` chỉ kiểm regex. **Fix**: `.refine()` kiểm tra ngày có thật.

### BUG-08 — dueDate sai định dạng · P3
- Lead push phiếu với `dueDate: "31/02/2026"` → `applied`. Payload giữ chuỗi sai, cột `due_date` = NULL (`collections.ts:94`), nên lọc/sắp xếp theo hạn ở server và client cho kết quả khác nhau (`QA-PUSH-12`). **Fix**: từ chối ngày không parse được (`invalid`).

### BUG-09 — Swagger công khai ở production · P3
- Instance `NODE_ENV=production` :3002 → `GET /api/docs/json` = 200 (`app.ts:47`). **Fix**: chỉ đăng ký swagger khi không phải production, hoặc yêu cầu admin.

### BUG-10 — Lỗ hổng dependency · P3
- `npm audit --omit=dev`: 3 high (`prisma` → `@prisma/config` → `deepmerge-ts`). Chỉ ảnh hưởng CLI migrate, không nằm trên đường xử lý request. **Fix**: theo dõi bản vá Prisma 6.x, hoặc lên Prisma 7 sau khi test hồi quy.

### BUG-11 — Brute force · P3
- Cấu hình production: 8 lần sai → 429 (PASS). Gửi thêm `X-Forwarded-For: 1.2.3.4` thì lại được thử (401) vì `TRUST_PROXY=true`. Trong compose, API chỉ `expose` và Caddy ghi đè XFF nên rủi ro thấp. Không có khoá theo tài khoản, nên tấn công phân tán nhiều IP không bị chặn. **Fix**: giới hạn thêm theo username; đặt `TRUST_PROXY` = IP Caddy thay vì `true`.

## Lỗi trong quá trình test (không phải lỗi ứng dụng)
- `QA-AUTH-08` trả 429 khi chạy lại probe trong vòng 1 phút: rate-limit đổi mật khẩu 5 lần/phút hoạt động đúng. Đã PASS ở lượt chạy cô lập.
- Lượt E2E đầu của `QA-UI-LOGOUT-01` timeout do script gọi sai hàm. Đã sửa script, retest PASS.

# 03 — Permission Matrix

Nguồn: `apps/api/src/sync/rules.ts`, `sync/pull.ts` (SCOPE_SQL), `attachments/access.ts`, `admin/routes.ts`, `webhooks/routes.ts`. Kết quả test: [05_SECURITY_TEST_CASES.md](05_SECURITY_TEST_CASES.md).

Ký hiệu: ✅ được phép · ❌ bị chặn · ◐ có điều kiện · ⚠️ **lỗ hổng** (backend cho phép ngoài thiết kế)

## Ma trận theo Role × Module

| Role | Module | View | Create | Update | Delete | Approve | Export/Print | Data Scope (thiết kế) | Backend Enforcement | Test Result |
|---|---|---|---|---|---|---|---|---|---|---|
| admin | Users | ✅ | ✅ | ✅ | ❌ (khoá) | — | — | Toàn bộ | `requireRole('admin')` | T07 PASS |
| lead | Users | ❌ (chỉ danh bạ qua pull) | ❌ | ❌ | ❌ | — | — | — | requireRole | T07 PASS (403) |
| qc / mer | Users/Audit/Webhook events | ❌ | ❌ | ❌ | ❌ | — | — | — | requireRole | T07 PASS (403) |
| admin, lead | PO | ✅ | ✅ (PUT admin/pos) | ✅ | ❌ | — | ✅ | Toàn bộ | requireRole | T07 PASS |
| qc / mer | PO | ◐ | ❌ | ❌ | ❌ | — | ◐ | PO của phiếu trong scope | SCOPE_SQL | ⚠️ mở rộng qua VULN-03 |
| admin, lead | Inspection | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Toàn bộ | rules.ts | PASS |
| qc | Inspection | ◐ | ❌ | ◐ phiếu được giao, trước khi nộp | ❌ | ❌ | ◐ | assignedTo hoặc followers | rules.ts | ⚠️ **FAIL** – đọc mọi phiếu (VULN-01), tự thêm follower (VULN-03), xoá follower người khác (T04) |
| mer | Inspection | ◐ | ❌ | ❌ (chỉ followers) | ❌ | ❌ | ◐ | followers | rules.ts | ⚠️ **FAIL** – T01, T03 |
| admin, lead | NCR | ✅ | ✅ | ✅ | ✅ | ✅ (đóng/xử lý) | ✅ | Toàn bộ | rules.ts | PASS |
| qc | NCR | ◐ | ✅ (createdBy = mình, open) | ◐ NCR của mình, trừ trường xử lý | ❌ | ❌ | ◐ | NCR thuộc PO trong scope / tự tạo / follow | rules.ts | ⚠️ **FAIL** – đọc mọi NCR (VULN-01), NCR tham chiếu ảnh người khác (VULN-04) |
| mer | NCR | ◐ | ❌ | ❌ (followers) | ❌ | ❌ | ◐ | như trên | rules.ts | ⚠️ FAIL (VULN-01) |
| admin, lead | CAPA / ShipException | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Toàn bộ | isOps | PASS |
| qc / mer | CAPA | ◐ | ❌ | ❌ | ❌ | ❌ | — | CAPA của NCR trong scope | isOps | ⚠️ **FAIL** – T02 đọc CAPA-001 |
| qc | Container Load | ◐ | ❌ | ◐ load được giao (checklist/status/photos/containerNo) | ❌ | — | — | assignedTo | checkLoad | NOT TESTED riêng (cùng lỗi VULN-01 áp dụng) |
| mer | Container Load | ❌ | ❌ | ❌ | ❌ | — | — | — | checkLoad | NOT TESTED |
| Mọi role | Notification | ◐ của mình | ⚠️ gửi tới bất kỳ ai | ◐ chỉ `read` của mình | ❌ | — | — | to_user = mình | checkNotification | ⚠️ **FAIL** – T02 đọc của lead1; T05 gửi giả mạo |
| admin, lead, qc | Attachment upload | — | ◐ bản ghi trong scope | — | ❌ | — | — | canViewEntity | access.ts | T11 PASS (qc2 ngoài scope 403) |
| mer | Attachment upload | — | ❌ | — | ❌ | — | — | — | canUploadRole | T11 PASS (403) |
| Mọi role | Attachment view | ◐ | — | — | — | — | — | Bản ghi chủ sở hữu trong scope | canViewEntity + viaReferencingNcr | ⚠️ **FAIL** – T11 (VULN-04) |
| Mọi role | Sync conflicts | ◐ của mình (ops: tất cả) | — | ◐ resolve | — | — | — | userId | routes.ts | ⚠️ chứa payload ngoài scope (VULN-01) |
| admin | Audit log, Webhook events, Replay | ✅ | — | ✅ replay | — | — | ✅ | Toàn bộ | requireRole | T07 PASS |
| Base Service | Webhook PO | — | ✅ | ✅ (ghi đè PO) | — | — | — | Mọi PO | shared token | ⚠️ token qua query (T10) |
| Ẩn danh | Health, Swagger | ✅ | — | — | — | — | — | — | không auth | ⚠️ T08 (LOW) |
| Ẩn danh | Mọi API khác | ❌ | ❌ | ❌ | ❌ | — | — | — | requireUser | T08 PASS (401) |
| User bị khoá | Mọi API | ❌ | ❌ | ❌ | ❌ | — | — | — | resolveSession `active` + revoke | T08 PASS (401) |

## Ghi chú phân quyền phía Frontend

`legacy/app.js` có `NAV[role]`, `can()`, `canEditTask()` và router chặn trang theo role — **chỉ là UX**. Mọi ô ⚠️ ở trên khai thác được bằng gọi API trực tiếp (DevTools/curl) mà không cần chỉnh UI. Field-level: server chỉ khoá một số field cho QC (`locked` list); mọi field khác (kể cả field mới) được chấp nhận (VULN-20).

## Tenant isolation
Ứng dụng đơn doanh nghiệp — **NOT APPLICABLE**. Trường `org` của user chỉ mang tính hiển thị, không dùng để phân tách dữ liệu.

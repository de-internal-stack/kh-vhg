# 09 — Regression Report

Ngày: 2026-11-18 · Phạm vi sửa (đã được chủ dự án duyệt): **BUG-01, BUG-02, BUG-03**. Môi trường giống lượt kiểm thử đầu: DB `vhgqc_qa`, API :3000 chạy code đã sửa, `vite preview` :4173 phục vụ bản build mới.

## Thay đổi đã thực hiện
| Bug | File | Thay đổi |
|---|---|---|
| BUG-01 | `apps/web/public/legacy/app.js` | Bọc `esc()` cho **303** chỗ chèn dữ liệu vào HTML: 279 chỗ dạng `${a.b}` (gồm cả kết quả gọi hàm như `getUser(x).name`), 11 chỗ dạng `${a.b\|\|'x'}` / `${a.b.substring()}`, 13 chỗ sửa tay (giá trị trong thuộc tính `value=`, `containerNo`, bản in, tóm tắt bảng lấy từ `textContent`, `poId` trong modal). `toast()` chuyển từ `innerHTML` sang `textContent`, vì có lời gọi chèn `location.hash` (`toast('Không tìm thấy '+m[2])`), tức là DOM XSS qua link. Không đổi nghiệp vụ hay biểu mẫu. |
| BUG-01 | `apps/web/test/legacy-escape.test.ts` (mới) | 3 test chặn tái phát: fail nếu xuất hiện lại `${obj.field}`, `${a.b\|\|x}` hoặc `${a.b.slice()}` thô trên dòng dựng HTML, hoặc nếu `toast` dùng lại `innerHTML`. |
| BUG-02 | `apps/api/src/sync/push.ts` | `assertAttachmentRefs()`: với user không phải Lead/Admin, URL `/files/<id>` **mới thêm** vào bản ghi phải là ảnh của chính bản ghi đó, hoặc ảnh của bản ghi mà user `canViewEntity`. Nếu không, mutation bị `rejected forbidden`. Id chưa tồn tại vẫn được phép, vì offline thì bản ghi lên trước ảnh và lượt upload sau đó cũng bị kiểm quyền. |
| BUG-02 | `apps/api/src/attachments/routes.ts` | Lớp phòng thủ thứ hai: `viaReferencingNcr` chỉ cho xem ảnh khi đó là ảnh của **phiếu** và NCR có `insp_id` trùng phiếu đó. Cách này cũng chặn các tham chiếu độc hại đã lỡ ghi vào DB trước khi sửa. |
| BUG-03 | `apps/api/src/sync/push.ts` | Upsert lên bản ghi đã có `deleted_at` bởi user không phải Lead/Admin → `rejected forbidden` ("Bản ghi đã bị xoá — không thể tạo lại"). |
| BUG-02/03 | `apps/api/test/api.test.ts` | 2 test hồi quy: lấy ảnh qua NCR tự tạo (cả hai lớp, cộng trường hợp hợp lệ: ảnh chưa upload) và tạo lại NCR đã xoá. |
| — | `e2e/qa-audit.spec.ts` | Thêm `QA-UI-XSS-02`: payload ở PO (product/factory/buyer/dòng), NCR (desc/label/disposition), lý do trả lại; mở 16 màn + 3 panel chi tiết, desktop + mobile, với 3 vai trò. Dùng PO/phiếu riêng để không làm bẩn dữ liệu seed. |

Bản sao `app.js` trước khi sửa: `.devdata/app.js.bak-qa`.

## Kết quả hồi quy
| Bộ | Baseline (trước sửa) | Sau sửa |
|---|---|---|
| `npm -w apps/api run typecheck && test` | 40/40 | **42/42 PASS** (`evidence/regression-unit-api.log`) |
| `npm -w apps/web run typecheck && test && build` | 12/12 | **15/15 PASS**, build OK (`evidence/regression-unit-web.log`) |
| Playwright desktop + mobile (toàn bộ) | 22/23 (XSS-01 FAIL) | **24/24 PASS** (`evidence/regression-e2e.log`) |
| API probe (sau `reset-demo`) | 56 PASS / 6 FAIL / 1 BLOCKED | **58 PASS / 4 FAIL / 1 BLOCKED** (`evidence/regression-api-probe.json`) |

### Các case từng FAIL
| Case | Trước | Sau |
|---|---|---|
| QA-UI-XSS-01 (NCR desc, Lead) | script chạy 3 lần | 0. **PASS** |
| QA-UI-XSS-02 (mới, toàn màn hình, 3 vai trò) | Chạy trên bản build cũ: payload kích hoạt hàng chục lần ở Lead, QC và Mer (`evidence/xss2-against-old-build.log`), chứng minh test bắt được lỗi | `{lead1:[], qc1:[], mer1:[]}`. **PASS** |
| QA-ATT-06 (IDOR ảnh qua NCR) | 200 | NCR bị `rejected forbidden`; GET ảnh → 404. **PASS** |
| QA-PUSH-21 (tạo lại NCR đã xoá) | applied | `rejected forbidden`. **PASS** |

### Chức năng liên quan đã kiểm lại (không phát sinh lỗi)
- Luồng Lead (giao, giao lại, trả lại, duyệt ngoại lệ, NCR, CAPA, container, ngoại lệ giao hàng), luồng QC (lỗi → NCR **dùng lại ảnh của phiếu**, thông báo, container), Merchandiser, workflow giao → nộp → duyệt.
- Ảnh offline: 10 ảnh, restart, upload bị ngắt, không trùng. Test API "photos reused by an NCR are visible to whoever can see that NCR" vẫn PASS.
- Xung đột hai thiết bị, khôi phục bản nháp, responsive 9 độ rộng, a11y trang đăng nhập, đăng xuất.

### Còn FAIL (ngoài phạm vi lần sửa này, không phải hồi quy)
QA-IDEM-02 (BUG-06), QA-ADM-06 (BUG-07), QA-PUSH-12 (BUG-08), QA-MISC-05 (BUG-09), QA-DB-01 (BUG-05: DB dev chưa migrate), QA-SEC-LOG (BUG-04), QA-SEC-RL-02 (BUG-11), QA-SEC-DEP (BUG-10).

## Lệnh chạy lại
```bash
npm -w apps/api run typecheck && npm -w apps/api test
npm -w apps/web run typecheck && npm -w apps/web test && npm -w apps/web run build
DATABASE_URL=postgresql://postgres@localhost:55432/vhgqc_qa DEMO_PASSWORD=... npx playwright test --project=desktop-chromium --project=mobile-chromium
# probe: reset-demo trên vhgqc_qa trước, API :3000 trỏ vhgqc_qa
QA_BASE=http://localhost:3000 node tools/qa/api-probe.mjs --out docs/qa/evidence/regression-api-probe.json
```

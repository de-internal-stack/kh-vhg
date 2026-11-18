# 10 — Production Readiness

## Kết luận (cập nhật sau hồi quy 2026-11-18): vẫn **NO-GO**

- **Đã xử lý và hồi quy PASS**: BUG-01 (P0 XSS), BUG-02 (P1 IDOR ảnh), BUG-03 (P2 tạo lại NCR đã xoá). Xem `09_REGRESSION_REPORT.md`.
- **Lý do vẫn chặn**: 2 lỗ hổng P1 về đọc dữ liệu ngoài phạm vi (BUG-12 lộ dữ liệu qua conflict, BUG-13 tự theo dõi để thấy phiếu bất kỳ). Hai lỗi này do phiên security audit phát hiện và QA đã tái hiện. Phiên đó dự kiến xử lý tiếp.
- Còn NOT TESTED / BLOCKED: thiết bị thật iOS/Android, công thức biểu mẫu, diễn tập backup/restore.

Khi BUG-12 và BUG-13 được sửa và hồi quy PASS, cùng với pilot trên thiết bị thật, ứng dụng có thể được xét ở mức **CONDITIONAL GO**. Các rủi ro P2/P3 còn lại (BUG-04 … BUG-11) có thể chấp nhận kèm kế hoạch xử lý.

<details><summary>Kết luận ban đầu (trước khi sửa)</summary>

NO-GO do BUG-01 (P0) và BUG-02 (P1) cùng các hạng mục NOT TESTED/BLOCKED.
</details>

Phần lõi (đồng bộ offline, idempotency, xung đột, ảnh, phục hồi DB, hiệu năng) đã cho kết quả tốt.

## Điểm chất lượng (thang 100)
| Tiêu chí | Tối đa | Điểm | Căn cứ |
|---|---:|---:|---|
| Functional correctness | 20 | 16 | 7 luồng E2E chính PASS (giao/làm/nộp/duyệt, NCR, CAPA, container, Mer). Trừ điểm: Xuất Excel/Word, Web Push, song ngữ còn TODO; chưa test thiết bị thật |
| Business logic | 20 | 15 | State machine, khoá trường, lịch sử chỉ thêm, `approvedAt` do server, tổng qty PO đều đúng. Trừ điểm: BUG-03, BUG-07, BUG-08; công thức biểu mẫu BLOCKED và chỉ tính ở client |
| UI/UX & Responsive | 10 | 7 | 9 độ rộng × 10 màn không tràn; trang đăng nhập đạt target 44 px, có label. Chưa audit WCAG toàn app, chưa test thiết bị thật |
| API & Database | 10 | 8 | Validate tốt, lỗi thân thiện, FK/unique, idempotency, conflict. Trừ điểm: DB dev lệch migration và health không phát hiện (BUG-05); validate ngày |
| Security | 15 | 7 | Nền tảng tốt (scrypt, cookie, CSRF, rate-limit, upload). P0 XSS và P1 IDOR ảnh đã sửa (hồi quy PASS, có test chặn tái phát). Còn 2 P1 đọc dữ liệu ngoài phạm vi (BUG-12/13) |
| Performance | 10 | 8 | 0 % lỗi tới 100 VU; sync lần đầu 12k bản ghi 1,5 s; bão hoà ~30 trang lớn/s ở 1 process. Chưa soak test |
| Reliability & Recovery | 5 | 4 | Tự phục hồi sau khi DB restart; offline/upload bị ngắt PASS. Backup/restore chưa diễn tập lại |
| Code quality & Maintainability | 5 | 3 | TS strict, test tốt cho lớp mới. Trừ điểm: `legacy/app.js` 3.200 dòng dùng hàm global và innerHTML; **không có git** |
| Deployment readiness | 5 | 3 | Có Dockerfile, compose, Caddy TLS/CSP, migrate on start, healthcheck, script backup. Lần này chưa dựng lại; Swagger public; không version control |
| **Tổng** | **100** | **71** | Sau hồi quy (trước sửa: 68). Business logic +1 nhờ sửa BUG-03 |

## Thống kê
Sau hồi quy: tổng 99 test case · PASS 84 · FAIL 8 · BLOCKED 3 · NOT TESTED 4 · PASS/đã thực thi 84/92 = 91,3 % · Bao phủ 92,9 % · Lỗi còn mở: P0 0 · P1 2 (BUG-12/13) · P2 2 · P3 6 · Đã sửa: 3 (BUG-01/02/03).

## Rủi ro còn tồn tại
| Rủi ro | Mức | Kiểm soát đề xuất |
|---|---|---|
| Đọc phiếu ngoài phạm vi qua conflict / tự theo dõi (BUG-12/13) | Cao | Sửa trước go-live (phiên security audit đảm nhận) |
| XSS tái phát khi sửa `legacy/app.js` | Thấp (đã sửa) | Test `legacy-escape.test.ts` + E2E XSS-01/02 phải chạy trong CI |
| Không có version control → khó rollback, khó truy vết | Trung bình | Đã `git init` (phiên khác); cần commit baseline |
| Công thức biểu mẫu chưa được xác nhận | Trung bình | KH cung cấp bộ dữ liệu + kết quả mong đợi |
| Hành vi trên iOS Safari (PWA, camera, IndexedDB quota) chưa kiểm | Trung bình | Pilot với 2–3 thiết bị thật |
| Ánh xạ PO Base Service mới thử với dữ liệu mẫu | Trung bình | Theo dõi `webhook_events` tuần đầu, dùng replay |
| Secret webhook có thể đã nằm trong log | Thấp–TB | Xoay vòng secret |

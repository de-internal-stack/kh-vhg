# 04 — Test Results

Chi tiết từng case: `03_TEST_CASES.csv`. Log gốc: `evidence/`.

## Tổng hợp
| Chỉ số | Giá trị |
|---|---|
| Tổng test case | **97** |
| PASS | **79** |
| FAIL | **11** |
| BLOCKED | **3** (dữ liệu loads trong probe, công thức biểu mẫu, payload Base Service thật) |
| NOT TESTED | **4** (WCAG toàn app, soak/memory, backup-restore/Docker, thiết bị thật & Safari/Firefox) |
| Tỷ lệ PASS / đã thực thi | 79 / 90 = **87,8 %** |
| Bao phủ phạm vi (đã thực thi / kế hoạch) | 90 / 97 = **92,8 %** |
| Lỗi theo mức | P0: **1** · P1: **1** · P2: **3** · P3: **6** |

## Theo bộ test
| Bộ | Kết quả | Bằng chứng |
|---|---|---|
| Vitest API (sẵn có) | 40/40 PASS | `evidence/unit-tests.log` |
| Vitest Web + typecheck (sẵn có) | 12/12 PASS | như trên |
| Build API + Web | PASS | như trên |
| API black-box probe (mới) | 63 case: 56 PASS, 6 FAIL, 1 BLOCKED (AUTH-08: PASS khi chạy cô lập) | `evidence/api-probe.json`, `api-probe.log` |
| Playwright E2E (sẵn có + `qa-audit.spec.ts`) | 23 test: 22 PASS, 1 FAIL (XSS) | `evidence/e2e-full.log`, `e2e-qa-audit.log`, ảnh `*.png` |
| Rate-limit / Origin / cookie (cấu hình prod) | 3 PASS, 1 FAIL | Bảng trong `06_SECURITY_REPORT.md` |
| Hiệu năng | 3 PASS, 1 NOT TESTED | `evidence/load-*.jsonl`, `fullsync-10k.jsonl` |
| Phục hồi DB | PASS | `evidence/db-outage.txt` |

## Kết quả nổi bật
**Hoạt động đúng (có bằng chứng)**
- Phân quyền ở server rất chặt. QC không tạo/giao/duyệt phiếu được, không sửa phiếu người khác, không sửa phiếu đã nộp/duyệt, không xoá/sửa lịch sử. Merchandiser chỉ đổi được người theo dõi. Lead không bỏ qua bước nộp; trả lại phiếu phải có lý do; `approvedAt` do server đóng dấu.
- Pull trả đúng phạm vi theo vai trò; danh bạ user không lộ username/hash.
- Idempotency: gửi lại cùng mutation chỉ áp 1 lần. 10 request đồng thời sửa cùng trường → đúng 1 applied, 9 conflict. 5 request sửa 5 trường khác nhau → hợp nhất đủ, không mất dữ liệu.
- Upload ảnh: chặn file giả, sai checksum, ảnh 56 MP, file > 25 MB, path traversal, dùng lại id; tải lại idempotent.
- Input độc hại (SQL trong id/cursor, JSON hỏng, body > 1 MB, mật khẩu 10.000 ký tự, Unicode) → 400/401/413, không 500.
- Offline: 10 ảnh qua restart và upload bị ngắt, nháp sống sót sau reload, xung đột hai thiết bị hiển thị cho người dùng chọn.
- Responsive: không tràn ngang ở 9 độ rộng (320 → 1920) với 10 màn chính của QC và Lead.
- Đăng xuất thu hồi phiên; IndexedDB tách theo người dùng (`vhgqc-u-<id>`), không rò dữ liệu sang tài khoản khác.

**Không đạt**: BUG-01 … BUG-11 (xem `05_BUG_REPORT.md`).

## Ghi chú độ tin cậy
- Probe API là test có ghi dữ liệu và **phải chạy trên DB vừa `reset-demo`**. Chạy lặp trên dữ liệu đã đổi sẽ cho FAIL giả (đã gặp và loại bỏ).
- `app.ts` bị một phiên khác sửa trong lúc test. Các lượt chạy cuối (probe, E2E đầy đủ) diễn ra **sau** thay đổi đó.

## Cập nhật sau hồi quy (2026-11-18)
BUG-01/02/03 đã sửa, xem `09_REGRESSION_REPORT.md`. CSV đã cập nhật: **99** case · PASS **84** · FAIL **8** · BLOCKED 3 · NOT TESTED 4 · PASS/đã thực thi **91,3 %**. API 42/42, Web 15/15, E2E 24/24, API probe 58 PASS / 4 FAIL / 1 BLOCKED.

Bổ sung **BUG-12, BUG-13 (P1)**: phiên security audit phát hiện, QA đã xác minh (`evidence/verify-peer-vulns.log`). Probe ban đầu của QA bỏ sót hai lỗi này vì luôn gửi đúng `baseVersion` và không thử "tự theo dõi" phiếu ngoài phạm vi.

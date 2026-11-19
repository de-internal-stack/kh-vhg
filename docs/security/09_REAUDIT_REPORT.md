# 09 — Báo cáo re-audit (Phase 4)

**Ngày:** 2026-11-18 · **Phạm vi:** branch `security/remediation-2026-11` (commit `b0854de`), so với baseline `1562cd1`.
**Kết luận: 🟡 CONDITIONAL GO.** Không còn lỗ hổng Critical/High đang mở trong phạm vi đã kiểm tra. Chỉ được triển khai khi đáp ứng các điều kiện ở mục 6 và có người có thẩm quyền ký duyệt.

## 1. Phương pháp
1. Chạy lại **nguyên bản** bộ PoC lúc audit (11 kịch bản, không chỉnh sửa) trên DB test.
2. Chạy toàn bộ test tự động: API (Vitest), Web (Vitest), E2E Playwright (desktop + mobile) **dưới CSP Production**.
3. Quét lại dependency (`npm audit`) và secret trong toàn bộ lịch sử Git (15 commit; dùng pattern thủ công, gitleaks chưa cài).
4. **Review độc lập** diff khắc phục do một agent riêng thực hiện, không được biết trước kết luận. Tôi kiểm chứng từng phát hiện trước khi xử lý.
5. Kiểm tra hạ tầng trên một stack Docker riêng (tên project khác, không publish cổng): quyền DB, tách mạng, capability, CSP header, health ở chế độ production.

## 2. Kết quả chạy lại PoC gốc

| PoC | Lỗ hổng | Trước | Sau |
|---|---|---|---|
| T01 | VULN-01 Mer đọc phiếu ngoài phạm vi | conflict + toàn bộ dữ liệu | `rejected`, không dữ liệu |
| T02 | VULN-01 QC đọc CAPA / thông báo người khác; lưu conflict | lộ dữ liệu, lưu 2 conflict | `rejected`; 0 conflict |
| T03 | VULN-03 Mer tự follow phiếu ngoài phạm vi | `applied`, pull thấy phiếu + PO | PoC dừng ngay bước đầu (không còn đọc được dữ liệu phiếu); kịch bản đầy đủ trong `security.test.ts` → `rejected` |
| T04 | VULN-03 QC xoá follower người khác | `applied` | như trên → `rejected` |
| T05 | VULN-06 Thông báo giả mạo | `applied` | `rejected` |
| T06 | Lưu payload HTML (tiền đề XSS) | `applied` | `applied` (dữ liệu được lưu như văn bản; UI escape + CSP — E2E `QA-UI-XSS-02` PASS) |
| T07 | API admin/role | PASS | PASS |
| T08 | Swagger / health công khai | lộ | ẩn ở `NODE_ENV=production` (đã xác minh qua proxy trên stack Docker; PoC chạy `NODE_ENV=test` nên vẫn thấy) |
| T09 | Brute force | 15 lần sai rồi vẫn đăng nhập được | bị khoá sau 5 lần sai (cả khi nhập đúng mật khẩu) |
| T10 | Token webhook qua `?token=` | 200 | 401 |
| T11 | VULN-04 Đọc ảnh qua NCR tự tạo | 200 | push `rejected`, đọc 404 |

## 3. Test tự động

| Bộ test | Kết quả |
|---|---|
| API (gồm 13 test bảo mật mới trong `security.test.ts`, test HMAC webhook) | **56/56** |
| Web (gồm test escape của QA, 6 test interpreter/allowlist) | **21/21** |
| E2E Playwright desktop + mobile, chạy dưới CSP Production | **27/27** |
| Mutation đồng bộ bị từ chối trong lượt E2E đầy đủ | **0** (không có luồng nghiệp vụ hợp lệ nào bị chặn nhầm) |

## 4. Phát hiện mới từ review độc lập

| ID | Mức | Phát hiện | Xử lý |
|---|---|---|---|
| RA-01 | HIGH | `backup-crypto.sh` dùng pipe `tar \| openssl` mà không có `pipefail`: nếu tar lỗi, script vẫn tạo bộ file mã hoá trông hợp lệ và **xoá bản rõ** | ✅ Fixed `b0854de`: ghi tar ra file, kiểm tra đủ số file rồi mới mã hoá. Đã giả lập tar lỗi và archive thiếu file: bản rõ được giữ, không để lại file dở. Khoá AES truyền qua biến môi trường thay vì argv |
| RA-02 | MEDIUM | Tài khoản bị khoá trả `429 account_locked` → lộ username tồn tại; ai biết username có thể khoá admin tới 24 giờ | ✅ Fixed `b0854de`: mọi lần đăng nhập thất bại trả cùng một phản hồi 401; khoá tối đa 1 giờ. Admin đặt lại mật khẩu thì mở khoá |
| RA-03 | LOW–MED | Interpreter cho gọi **mọi** hàm do app định nghĩa → markup bị chèn có thể kích hoạt hàm nguy hiểm | ✅ Fixed `b0854de`: `HANDLER_ALLOWLIST` (112 hàm UI thực dùng), chỉ gọi bằng tên đơn; unit test quét mã nguồn để không bỏ sót |
| RA-04 | MEDIUM (cấu hình) | Webhook vẫn nhận token tĩnh khi không gửi chữ ký; request đã ký có thể phát lại trong ±5 phút (dedupe theo event-id che được phần lớn) | ⏳ Open — bật `BASE_WEBHOOK_REQUIRE_SIGNATURE=true` khi Base Service ký HMAC; yêu cầu Base Service gửi `X-Event-Id` |
| RA-05 | LOW | Thông báo bị từ chối nếu tới server **trước** bản ghi mà nó tham chiếu (thứ tự hàng đợi) | ⏳ Open (theo dõi) — outbox gửi `inspections`/`ncrs` trước `notifications`; E2E 0 lần từ chối |
| RA-06 | LOW | Handler giờ chạy ở listener trên `document`: `stopPropagation()` trong handler không chặn được listener gắn trực tiếp trên phần tử con | ⏳ Accepted — UI không dùng mẫu này; E2E đầy đủ PASS |
| RA-07 | LOW | `onkeyup`/`onerror`… không được interpreter hỗ trợ | Not applicable — đã kiểm tra: UI chỉ dùng 6 loại sự kiện, tất cả đều được hỗ trợ |
| — | — | SeaweedFS khởi tạo trên volume mới khi `cap_drop: ALL` | Đã xác minh chạy được trên stack thử với volume mới |

## 5. Trạng thái lỗ hổng sau re-audit

| Mức | Lúc audit | Đã sửa và xác minh | Còn mở |
|---|---|---|---|
| CRITICAL | 2 | 2 (VULN-01, 02) | 0 |
| HIGH | 3 (+1 RA-01) | 4 (VULN-03, 04, 05, RA-01) | **0** |
| MEDIUM | 8 (+2 RA) | 8 (VULN-06…12, RA-02) | VULN-13 (một phần), RA-04 |
| LOW | 8 (+3 RA) | 3 (VULN-14, 19, RA-03) | VULN-15, 16, 17, 18, 20, 21 (một phần), RA-05, RA-06 |
| INFO | 3 | 1 (VULN-23) | VULN-22, 24 |

Chi tiết từng mục: [02_VULNERABILITY_REGISTER.md](02_VULNERABILITY_REGISTER.md), nhật ký: [04_SECURITY_REMEDIATION_PLAN.md](04_SECURITY_REMEDIATION_PLAN.md).

**Rủi ro mới phát sinh từ đợt sửa:**
- Thay đổi chính sách mật khẩu và khoá tài khoản làm đổi cách đăng nhập (người dùng cần được thông báo).
- Webhook không còn nhận `?token=`. Nếu Base Service đang dùng query string, tích hợp sẽ ngừng cho tới khi họ chuyển sang header.
- Ô "xoá dữ liệu khi đăng xuất" được chọn sẵn, nên người dùng trên máy cá nhân sẽ phải tải lại dữ liệu sau mỗi lần đăng nhập.

## 6. Điều kiện để triển khai Production (CONDITIONAL GO)
1. **Secret:** rotate toàn bộ (`POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, S3, `BASE_WEBHOOK_SECRET`); `.env` Production không chứa `ADMIN_PASSWORD` sau seed; `APP_EXTRA_ORIGINS` rỗng.
2. **Tắt tunnel** `cloudflared` đang chạy trên máy dev; không public stack dev.
3. **Triển khai đúng cấu hình mới** (`docker compose up -d --build`): service `migrate` + `db-roles` chạy trước API; xác nhận `current_user = vhgqc_app`.
4. **Backup:** tạo cặp khoá (`backup-crypto.sh keygen`), đặt `BACKUP_PUBLIC_KEY`, cấu hình off-site; **diễn tập restore thành công trên hạ tầng thật** và ghi nhận RTO/RPO.
5. **Webhook:** thống nhất với Base Service dùng header (không query); lộ trình bật `BASE_WEBHOOK_REQUIRE_SIGNATURE=true`.
6. TLS và firewall trên server thật chỉ mở 80/443 (SSH giới hạn IP); kiểm tra lại header CSP và HSTS trên domain thật.
7. Người có thẩm quyền ký chấp nhận các rủi ro còn mở (mục 5) cùng kế hoạch P2.

## 7. Hạn chế của re-audit
- XSS: đã có E2E chạy thật trong trình duyệt dưới CSP, nhưng chưa chạy DAST (OWASP ZAP) hay fuzz toàn bộ màn hình.
- Chưa có Trivy/Grype/gitleaks; quét secret dùng pattern thủ công.
- Chưa kiểm tra server Production thật (TLS, firewall, pg_hba) và thiết bị di động thật.
- Review độc lập do AI thực hiện. Vẫn khuyến nghị một pentest độc lập do người thực hiện trước hoặc ngay sau go-live.

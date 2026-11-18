# 05 — Security Test Cases

## Môi trường thực hiện
- 2026-11-18, máy dev, DB `vhgqc_test` (PostgreSQL 16 cục bộ :55432), storage `fs`, dữ liệu demo được `resetDemo()` nạp lại trước khi chạy.
- Harness: file PoC Vitest đặt **ngoài repo** (scratchpad), import `apps/api/test/setup.ts` (`freshApp`, `loginAs`, `call`, `pullAll`, `multipart`); gọi API qua `app.inject` (đi qua đủ hook auth/CSRF/rate-limit của Fastify).
- Kết quả bên dưới là output thật của lần chạy; không có kết quả giả định. "Expected" là hành vi an toàn mong đợi.

## Kết quả đã thực hiện

| ID | Kịch bản | Role | Expected | Actual | Kết quả |
|---|---|---|---|---|---|
| T01 | Push upsert conflict vào `INS-002` (không thuộc scope) | mer | rejected, không dữ liệu | `conflict`, serverData đầy đủ (assignedTo=qc2, history, photos…) | ❌ FAIL → VULN-01 |
| T02 | Push delete conflict vào `CAPA-001` và notification `N-seed-0` của lead1 | qc | rejected | `conflict` + payload; notification `to=lead1`; 2 conflict được lưu cho qc2 | ❌ FAIL → VULN-01 |
| T03 | Tự thêm mình vào followers `INS-005` rồi pull | mer | rejected | `applied`; pull có INS-005 và PO của nó (trước đó không có) | ❌ FAIL → VULN-03 |
| T04 | Ghi đè followers `INS-001` (`["mer1"]` → `["qc2"]`) | qc | rejected | `applied` | ❌ FAIL → VULN-03 |
| T05 | Tạo notification gửi `admin1` nội dung tuỳ ý/HTML | qc | rejected | `applied` | ❌ FAIL → VULN-06 |
| T06 | Lưu `<img src=x onerror=…>` vào `checklistItems[0].note` phiếu của mình | qc | được lưu (dữ liệu) nhưng UI phải escape | `applied` — UI không escape (xem VULN-02) | ❌ FAIL (kết hợp static) |
| T07a | `GET /admin/users` | lead | 403 | 403 | ✅ PASS |
| T07b | `POST /admin/users` tạo admin | qc | 403 | 403 | ✅ PASS |
| T07c | `PUT /admin/pos/PO-POC` | lead | 200 (thiết kế) | 200 (chấp nhận `<script>` trong product — không sanitize) | ✅ PASS (ghi chú VULN-02) |
| T07d | `PUT /admin/pos`, `GET /admin/audit`, `GET /admin/webhook-events` | qc | 403 | 403 / 403 / 403 | ✅ PASS |
| T08a | `GET /sync/pull` không cookie | — | 401 | 401 | ✅ PASS |
| T08b | `GET /api/docs/json` không cookie | — | 401/404 ở prod | 200 | ❌ FAIL (LOW) → VULN-14 |
| T08c | `GET /api/health` | — | chỉ status | lộ `db`, `storage`, `storageDriver` | ❌ FAIL (LOW) → VULN-19 |
| T08d | Login thiếu header `X-Requested-With` | — | 403 | 403 | ✅ PASS (CSRF) |
| T08e | Admin khoá qc3 → dùng cookie cũ của qc3 | qc | 401 | 401 | ✅ PASS |
| T08f | Thuộc tính cookie phiên | — | HttpOnly, SameSite, Secure (prod) | `HttpOnly; SameSite=Lax`; Expires +30 ngày (Secure tắt do env test) | ✅ PASS / ghi chú VULN-16 |
| T09a | Thông báo lỗi user tồn tại vs không tồn tại | — | đồng nhất | cùng 401 `invalid_credentials` (code review: có `burnTime`) | ✅ PASS |
| T09b | 15 lần sai mật khẩu rồi mật khẩu đúng | — | bị khoá tạm | 200 | ❌ FAIL → VULN-09 (lưu ý: env test LOGIN_RATE_MAX=1000) |
| T10 | Webhook với `?token=<secret>` | — | 401 | 200 | ❌ FAIL → VULN-10 |
| T11a | Upload ảnh | mer | 403 | 403 | ✅ PASS |
| T11b | Upload ảnh vào INS-006 (không được giao) | qc2 | 403 | 403 | ✅ PASS |
| T11c | Upload ảnh vào phiếu của mình | qc1 | 201 | 201 | ✅ PASS |
| T11d | Đọc trực tiếp ảnh của qc1 | qc2 | 404 | 404 | ✅ PASS |
| T11e | qc2 tạo NCR tham chiếu `/files/<uuid ảnh qc1>` rồi đọc | qc2 | push rejected / 404 | push `applied`, đọc **200** | ❌ FAIL → VULN-04 |

**Tổng:** 25 kiểm tra · 14 PASS · 11 FAIL.

## Kiểm tra tĩnh / công cụ

| Hạng mục | Công cụ | Kết quả |
|---|---|---|
| SCA | `npm audit` | 10 lỗ hổng (2 critical, 4 high, 4 moderate); runtime: 3 high cùng gốc `deepmerge-ts` qua prisma |
| SQL Injection | review toàn bộ `$queryRawUnsafe/$executeRawUnsafe` | Không phát hiện: giá trị luôn tham số hoá, identifier từ whitelist `COLLECTIONS` |
| Path traversal storage | review `storage/fs.ts`, `assertSafeKey` | An toàn: key sinh bởi server + kiểm tra prefix |
| Upload file độc hại (SVG/HTML/polyglot) | review `attachments/image.ts` | An toàn: chỉ jpeg/png/webp sau decode libvips, re-encode khi có metadata, giới hạn pixel |
| XSS legacy UI | review thủ công (sub-agent + xác minh) | ~60 sink không escape (VULN-02) |
| Secret trong bundle | grep `apps/web/src`, `public` | Không có secret trong frontend |
| TLS verify tắt / TODO bảo mật | grep `rejectUnauthorized`, `NODE_TLS`, `TODO` | Không có |

## NOT TESTED (lý do)

| Hạng mục | Lý do |
|---|---|
| Thực thi XSS trong trình duyệt (Playwright/ZAP) | Tránh thay đổi DB dev; cần chạy trên staging sau khi duyệt |
| DAST OWASP ZAP, Semgrep, Gitleaks, Trivy/Grype, SBOM | Công cụ chưa cài; không tải công cụ ngoài khi chưa được phê duyệt |
| Git history secret scan | Thư mục không phải Git repository |
| Race condition / concurrent push / DoS | Cần môi trường tải riêng; không chạy kiểm thử gây quá tải |
| Container Load authz (qc/mer) riêng | Ưu tiên thời gian; cùng cơ chế VULN-01 |
| Thiết bị thật (offline, máy dùng chung, đổi tài khoản) | Không có thiết bị |
| pg_hba, firewall, TLS Production, SSH | Không có quyền truy cập server |
| SeaweedFS cổng nội bộ (VULN-13) | Không dựng stack Docker trong phiên này |

## Test case cần bổ sung vào bộ test tự động (sau remediation)

1. Với **mỗi** collection × role non-ops: push upsert/delete conflict vào id ngoài scope → `rejected`, không `serverData` (VULN-01).
2. Followers: thêm mình vào bản ghi ngoài scope, xoá người khác, mer tự thêm → `rejected` (VULN-03).
3. NCR/inspection/load tham chiếu attachment không có quyền → `rejected`; `/files` → 404 (VULN-04).
4. Notification tới người không liên quan → `rejected` (VULN-06).
5. Webhook: token query → 401; HMAC sai/timestamp cũ/replay event-id → 401/duplicate (VULN-10).
6. Lockout: N lần sai → khoá; tự mở khoá (VULN-09).
7. Playwright XSS: payload trong mọi trường text (note, value, failDesc, desc, corrective, containerNo, rejectReason, PO product/factory/buyer, user name) + in báo cáo → không có `dialog` (VULN-02).
8. Logout → user khác offline không xem được ảnh cache (VULN-08).
9. Prod config: `/api/docs` 404, health tối giản, `.map` không phục vụ.
10. DB: app user không superuser, không xoá được audit log.
11. Regression nghiệp vụ: toàn bộ `apps/api/test/*.test.ts` + e2e `roles.spec.ts`, `flows.spec.ts`.

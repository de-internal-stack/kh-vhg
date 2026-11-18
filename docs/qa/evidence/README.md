# Evidence (2026-11-18)

Đã rà để loại mật khẩu và cookie phiên. Cookie/Authorization được logger redact; mật khẩu không xuất hiện trong file nào.

| File | Nội dung |
|---|---|
| unit-tests.log | Typecheck + Vitest API (40) / Web (12) + build |
| api-probe.json / .log | 63 kịch bản API black-box (lượt chạy trên DB vừa reset) |
| e2e-full.log | Playwright toàn bộ (23 test, desktop + mobile) |
| e2e-qa-audit.log, e2e-logout.log | Lượt chạy riêng của `e2e/qa-audit.spec.ts` |
| xss-ncr-list-lead.png | Màn NCR của Lead lúc payload XSS đã chạy (BUG-01) |
| resp-*.png, login-375.png | Ảnh responsive 320/768/1440 px |
| load-demo.jsonl, load-10k.jsonl | Kết quả tải 1/10/50/100 VU |
| fullsync-10k.jsonl, explain-scope.txt | Đồng bộ lần đầu 12k bản ghi; EXPLAIN query phạm vi |
| db-outage.txt | Tắt/bật PostgreSQL khi API đang chạy |
| npm-audit.txt | `npm audit --omit=dev` |
| api-qa-server.log, api-prodcfg.log, api-server.log | Log server lúc test (chứng cứ BUG-04, BUG-05) |

# 07 — Performance Report

Máy: laptop Windows 10 (dev). API là **một tiến trình Node chạy bằng tsx** (chưa build, chưa cluster), PostgreSQL 16 cục bộ. Số liệu dùng để so sánh tương đối, không phải SLA. Mỗi VU giả lập một IP riêng qua `X-Forwarded-For`, vì toàn bộ tải đến từ 127.0.0.1 sẽ chạm rate-limit 600/phút/IP (lượt đầu không giả lập IP có 100 % lỗi 429; đó là hành vi đúng của rate-limit).

## Dữ liệu demo (≈ 60 bản ghi nghiệp vụ, trang pull ≈ 69 KB)
| Endpoint | VU | p50 ms | p95 ms | p99 ms | req/s | lỗi |
|---|---:|---:|---:|---:|---:|---:|
| /auth/me | 1 / 10 / 50 / 100 | 16 / 10 / 33 / 56 | 28 / 17 / 45 / 63 | 28 / 20 / 46 / 66 | 68 / 989 / 1467 / 1711 | 0 % |
| pull full (Lead) | 1 / 10 / 50 / 100 | 17 / 36 / 178 / 348 | 52 / 61 / 236 / 460 | 59 / 92 / 288 / 485 | 45 / 247 / 265 / 263 | 0 % |
| pull full (QC, SQL phạm vi) | 1 / 10 / 50 / 100 | 17 / 21 / 99 / 208 | 22 / 32 / 111 / 292 | 52 / 39 / 113 / 294 | 58 / 439 / 498 / 430 | 0 % |

## 10.000 phiếu + 2.000 NCR (DB 16 MB, trang 500 bản ghi ≈ 900 KB)
| Kịch bản | VU | p50 | p95 | p99 | req/s | lỗi |
|---|---:|---:|---:|---:|---:|---:|
| pull trang đầu (Lead) | 1 / 10 / 50 / 100 | 71 / 312 / 1551 / 3044 ms | 113 / 580 / 2039 / 3646 ms | 122 / 887 / 2321 / 4395 ms | 13 / 29 / 30 / 31 | 0 % |
| pull trang đầu (QC) | 1 / 10 / 50 / 100 | 90 / 333 / 1696 / 3310 ms | 181 / 774 / 2010 / 3784 ms | 187 / 1092 / 2175 / 3943 ms | 10 / 26 / 29 / 29 | 0 % |
| Đồng bộ lần đầu, 1 thiết bị | Lead: 12.065 bản ghi, 25 trang, 18,2 MB, **1,47 s** (trang chậm nhất 86 ms) · QC: 3.701 bản ghi, 3,4 MB, **0,51 s** |||||

- Query phạm vi `inspections` (10k dòng): Seq Scan, **3,5 ms** (`evidence/explain-scope.txt`). Chưa cần index GIN cho `followers` ở quy mô này.
- Thông lượng bão hoà ở **~30 trang lớn/giây**: giới hạn CPU của một tiến trình Node khi serialize JSON khoảng 900 KB/trang. Đồng bộ tăng dần chỉ trả bản ghi thay đổi (vài KB), nên vận hành thường ngày nhẹ hơn nhiều.
- Frontend: JS 148 KB (gzip 49,6 KB), CSS 116 KB (gzip 21,8 KB). `legacy/app.js` 320 KB không minify/không nén lúc build (Caddy nén gzip/zstd khi phục vụ).

## Đánh giá & đề xuất ngưỡng
| Tiêu chí đề xuất | Kết quả |
|---|---|
| Đồng bộ tăng dần p95 < 1 s @ 50 VU | Đạt (demo: 236 ms) |
| Đồng bộ lần đầu < 10 s (10k bản ghi) | Đạt (1,5 s cho 1 thiết bị) |
| 100 thiết bị cùng đồng bộ lần đầu | p95 ≈ 3,7 s/trang, tổng ≈ 90 s/thiết bị. Chấp nhận được cho sự kiện hiếm (ví dụ tất cả cài mới cùng lúc) |

Đề xuất (không bắt buộc): giảm `limit` mặc định xuống 200 cho lần sync đầu, hoặc chạy API theo cluster / 2 replica nếu số người dùng > 50. Bật nén ở API khi không đi qua Caddy.

**NOT TESTED**: soak test nhiều giờ (memory leak), đo CPU/RAM theo thời gian, Lighthouse/Web Vitals trên thiết bị thật, 100.000 bản ghi.

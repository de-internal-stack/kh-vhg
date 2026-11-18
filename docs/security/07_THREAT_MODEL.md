# 07 — Threat Model

## 1. Architecture Diagram

```mermaid
flowchart LR
  subgraph Device["Thiết bị người dùng (không tin cậy)"]
    UI["legacy app.js + TS core"]
    IDB[("IndexedDB vhgqc-u-<user>")]
    SW["Service Worker\nCache: shell + vhgqc-files-v1"]
    UI --- IDB
    UI --- SW
  end
  subgraph Host["Docker host"]
    subgraph Edge["mạng mặc định (phẳng)"]
      P["Caddy 2.8\nTLS, CSP, static SPA"]
      A["API Fastify (node, non-root)"]
      DB[("PostgreSQL 16\nuser vhgqc = SUPERUSER")]
      S3[("SeaweedFS S3 :8333\n+9333/8080/8888 no-auth")]
    end
    BK[["backup.sh → BACKUP_DIR (plain)"]]
  end
  BS["Base Service (bên thứ ba)"]
  Dev["Cloudflare tunnel (dev)"]
  UI -- "HTTPS cookie vhg_sid" --> P
  P -- "/api/*, /files/*" --> A
  A --> DB
  A --> S3
  BS -- "POST webhook + token" --> P
  Dev -. "APP_EXTRA_ORIGINS" .-> A
  DB --> BK
  S3 --> BK
```

## 2. Data Flow Diagram

```mermaid
sequenceDiagram
  participant U as User (QC/Lead/Mer/Admin)
  participant B as Browser/PWA
  participant API as API
  participant PG as PostgreSQL
  participant OS as Object storage
  U->>B: đăng nhập (username/password)
  B->>API: POST /auth/login
  API->>PG: verify scrypt, tạo session (hash)
  API-->>B: Set-Cookie vhg_sid (HttpOnly)
  U->>B: tạo/sửa phiếu offline
  B->>B: lưu IndexedDB + outbox
  B->>API: POST /sync/push (mutations)
  API->>PG: lockRow → [conflict? trả serverData ⚠️] → authorizeMutation → write + audit
  B->>API: PUT /attachments/:id (ảnh)
  API->>OS: put ảnh đã strip EXIF + thumb
  B->>API: GET /sync/pull?cursor
  API->>PG: FEED_SQL theo SCOPE_SQL
  API-->>B: changes (payload jsonb)
  B->>B: render HTML từ payload ⚠️ (không escape)
  Note over B: Base Service → webhook → PO → render ở mọi client
```

## 3. Trust boundaries
1. **Internet ↔ Caddy** — TLS, CSP, body limit 30 MB.
2. **Caddy ↔ API** — tin cậy XFF (trustProxy=true).
3. **API ↔ PostgreSQL/S3** — một credential mạnh nhất (superuser, S3 Admin) → không có ranh giới thực.
4. **Server ↔ Client sync** — mọi payload từ client là không tin cậy; ngược lại, payload từ server **cũng phải coi là không tin cậy khi render** (do user khác viết).
5. **Base Service ↔ API** — shared secret, không chữ ký, không chống replay.
6. **Thiết bị ↔ người dùng khác trên cùng máy** — IndexedDB tách theo user, Cache Storage ảnh **không** tách.

## 4. Tài sản cần bảo vệ

| Tài sản | Phân loại | Vị trí |
|---|---|---|
| Kết quả kiểm định, NCR, CAPA, ảnh hiện trường | Confidential | PG `payload`, S3, IndexedDB, Cache Storage, file backup JSON |
| PO (khách hàng, nhà máy, số lượng, ETD, custom fields) | Confidential (thương mại) | PG, client |
| Tài khoản, mật khẩu hash, phiên | Restricted | PG `users`, `sessions` |
| Secret (DB, S3, webhook) | Restricted | `deploy/.env`, env container |
| Audit log, IP | Internal/Personal data | PG `audit_logs` |
| Backup | Restricted | BACKUP_DIR, `d:\_app_qc_vhg\backups` |

## 5. STRIDE

| Loại | Kịch bản | Kiểm soát hiện có | Khoảng trống | Vuln |
|---|---|---|---|---|
| Spoofing | Brute force/credential stuffing | rate-limit IP 10/phút, timing-safe | không lockout theo account, không MFA | 09 |
| Spoofing | Giả webhook Base Service | shared token | token qua query/log, không HMAC | 10 |
| Spoofing | Thông báo giả mạo từ "hệ thống" | `by` phải = user | `to`, nội dung tuỳ ý | 06 |
| Tampering | QC sửa followers / field ngoài thiết kế | rules.ts locked list | follower rule quá rộng; không allowlist field | 03, 20 |
| Tampering | Sửa/xoá audit log | — | app superuser | 05, 15 |
| Repudiation | Phủ nhận hành động | audit cho mọi mutation, login | không requestId, log trong cùng DB | 15 |
| Info Disclosure | Đọc bản ghi ngoài scope | SCOPE_SQL ở pull | lộ qua conflict push | **01** |
| Info Disclosure | Xem ảnh người khác | canViewEntity, UUID | đường vòng NCR | **04** |
| Info Disclosure | Máy dùng chung | IndexedDB per-user | cache ảnh chung, không wipe mặc định | 08 |
| Info Disclosure | Swagger, health, source map | — | công khai | 14, 18, 19 |
| DoS | Push 200 mutation × 8 MB; upload 25 MB; ảnh bomb | body limit, pixel limit, rate-limit 600/phút | không limit theo user cho push; không resource limit container | 12 |
| EoP | QC → Admin qua stored XSS | `esc()` một phần, CSP | ~60 sink, `unsafe-inline` | **02**, 07 |
| EoP | SQLi/RCE → chiếm DB/OS | query tham số hoá | superuser `COPY PROGRAM` | 05 |
| EoP | Chiếm container → đọc toàn bộ ảnh | — | SeaweedFS no-auth nội bộ, quyền Admin | 13 |

## 6. Chuỗi tấn công ưu tiên
1. **QC độc hại → Admin:** T06 lưu payload vào note → Lead mở/in phiếu → JS gọi `POST /admin/users` tạo admin → toàn quyền.
2. **Merchandiser tò mò → toàn bộ dữ liệu:** liệt kê `INS-001…`, `NCR-…`, `CAPA-…` qua conflict (VULN-01) → lấy UUID ảnh (QC tạo NCR tham chiếu ảnh — VULN-04) hoặc tự follow phiếu (VULN-03) → nhận ảnh + cập nhật vĩnh viễn.
3. **Lộ token webhook (qua log) → XSS hàng loạt:** gửi PO với `factory="<img onerror=…>"` → mọi user mở danh sách PO.

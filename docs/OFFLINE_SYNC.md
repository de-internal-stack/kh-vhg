# Offline-first & đồng bộ

Nguyên tắc: **Lưu trên máy trước → đồng bộ sau.** Không thao tác nào chờ mạng.

## Lưu trữ trên thiết bị (IndexedDB, Dexie)
Mỗi tài khoản một database `vhgqc-u-<userId>` (tách dữ liệu khi nhiều người dùng chung máy). `vhgqc-meta` chứa phiên hiện tại.

| Store | Nội dung |
|---|---|
| `records` | Bản sao làm việc của mọi bản ghi + users/POs, kèm version server đã biết |
| `outbox` (sync queue) | Mutation chờ gửi: `mutationId`, `baseVersion`, `fields`, `status` pending/failed/conflict, `attempts`, `sent` |
| `attachments` (local attachments + upload queue) | Blob ảnh, Blob thumbnail, checksum, kích thước, trạng thái `pending_upload/uploading/uploaded/failed` |
| `conflicts` | Xung đột chờ người dùng xử lý |
| `meta` | cursor, scopeKey, lastSyncAt, tuỳ chọn ảnh |

localStorage chỉ dùng cho tuỳ chọn giao diện (theme, panel mở/đóng).

## Ghi dữ liệu
1. UI sửa `DB` → `saveDB()`; khi gõ, autosave sau 0,8 s; khi ẩn tab/đóng trang/mở camera: lưu ngay.
2. `commit()` so sánh JSON từng bản ghi với snapshot → ghi `records` + `outbox` **trong một transaction**.
3. Gộp sửa liên tiếp vào mutation chưa gửi; **không** gộp vào mutation đã gửi mà chưa có phản hồi (để retry giữ đúng `mutationId`).
4. Lỗi ghi (đầy bộ nhớ) → báo đỏ "Không lưu được dữ liệu trên thiết bị!".

## Chu kỳ đồng bộ
`commit → push → upload ảnh → pull → giải phóng ảnh đã an toàn`.
- **Push**: theo thứ tự, mỗi bản ghi chỉ gửi mutation cũ nhất; ≤ 50/lô. Kết quả `applied` → cập nhật version, rebase mutation sau của cùng bản ghi; `conflict` → lưu xung đột; `rejected` → `failed` (không retry tự động).
- **Upload**: chỉ ảnh đang được bản ghi tham chiếu; bản ghi phải có trên server; tối đa 2 ảnh song song; lỗi tạm thời → backoff (5 s → 5 phút, có jitter), lỗi ảnh/quyền → `failed`.
- **Pull**: theo cursor, 500/trang. Nếu `scopeKey` đổi (được giao việc mới, đổi quyền) → kéo lại toàn bộ và xoá bản ghi ngoài phạm vi (không xoá bản ghi còn thay đổi chưa gửi).
- Bản ghi còn mutation chưa gửi **không bao giờ** bị dữ liệu server ghi đè.

### Kích hoạt
Mở app, có mạng lại (`online`), quay lại tab/app (`visibilitychange`, `focus`), sau khi lưu (1,5 s), mỗi 60 s khi app đang mở, bấm "Đồng bộ ngay". Không dựa vào `navigator.onLine` — trạng thái online được quyết định bằng request thật. **Không** dựa vào Background Sync (iOS không hỗ trợ khi app đóng): dữ liệu sẽ được gửi khi người dùng mở lại app.

### Nhiều tab
Web Locks: mỗi thời điểm chỉ một tab đồng bộ. BroadcastChannel báo các tab khác làm mới.

## Idempotency & chống trùng
- Bản ghi: mã do client sinh ngẫu nhiên + `mutationId` (UUID). Server lưu kết quả theo `mutationId` → gửi lại trả đúng kết quả cũ.
- Ảnh: UUID do client sinh, checksum SHA-256. Upload lại cùng UUID → server trả bản đã có (`duplicate: true`), không tạo file thứ hai. Đã kiểm chứng: server nhận ảnh nhưng mất phản hồi → retry → không trùng (E2E).

## Xung đột
- Server so `baseVersion` với `version`. Khác nhau → chỉ xung đột nếu **cùng trường** bị sửa sau `baseVersion` (`field_versions`); khác trường → tự merge.
- Bản ghi đã bị xoá trên server → xung đột (không tự hồi sinh).
- Người dùng thấy bảng so sánh "Bản của bạn / Bản trên server" và chọn **Giữ bản của tôi** (ghi đè có audit) hoặc **Dùng bản server**. Ảnh trên máy không bị xoá trong mọi trường hợp.

## Trạng thái hiển thị
Chip trên thanh trên: `Đã đồng bộ` · `Offline · 3 phiếu · 8 ảnh chờ` · `Đang đồng bộ…` · `2 lỗi đồng bộ` · `Cần đăng nhập lại`. Bấm vào → bảng chi tiết: bản ghi chờ, ảnh chờ, lỗi + "Thử lại"/"Bỏ thay đổi", xung đột, dung lượng, sao lưu.
- **Đã lưu trên máy**: có trong danh sách chờ. **Đã lưu trên server**: không còn trong danh sách. **Thiếu ảnh**: bản ghi đã lên server nhưng ảnh chưa.

## Dung lượng
- Xin `navigator.storage.persist()` khi thêm ảnh; hiển thị dung lượng đã dùng/quota; cảnh báo > 80 %; chặn lưu ảnh khi > 97 %; xử lý `QuotaExceededError`.
- Ảnh đã upload > 7 ngày: xoá bản full trên máy **sau khi** server xác nhận cùng checksum; giữ thumbnail.
- Không bao giờ tự xoá ảnh/bản ghi chưa đồng bộ. Cập nhật app không đụng IndexedDB.
- Không thể cam kết trình duyệt/HĐH không xoá IndexedDB (người dùng xoá dữ liệu, iOS dọn bộ nhớ khi không cài PWA). Giảm rủi ro: persist, cảnh báo, **Xuất bản sao lưu** (JSON gồm bản ghi + ảnh chưa đồng bộ) và **Khôi phục từ tệp**.

## Phiên offline
Đăng nhập lần đầu bắt buộc online. Sau đó mở app offline được trong `OFFLINE_SESSION_DAYS` (mặc định 7) kể từ lần xác thực online gần nhất. Không lưu mật khẩu. Khi có mạng: kiểm tra lại phiên/vai trò; vai trò đổi → resync toàn bộ; phiên hết hạn → dữ liệu vẫn trên máy, hiện nút "Đăng nhập lại" để đồng bộ.

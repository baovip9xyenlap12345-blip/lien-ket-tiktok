# Tự động trả lời bình luận Facebook — Bảo Quà Tặng

Khi khách bình luận vào bài viết của Trang, hệ thống tự trả lời ngay dưới bình luận đó:

> Cảm ơn Anh Chị đã quan tâm đến sản phẩm bên em, Anh Chị để lại SĐT hoặc liên hệ 0876123333

- Chạy miễn phí trên GitHub, **5 phút quét 1 lần** (giờ cao điểm GitHub có thể trễ thêm vài phút). Không cần thuê máy chủ, không cần bật máy tính.
- Mỗi bình luận của khách chỉ được trả lời **1 lần** — chạy lại bao nhiêu lần cũng không trả lời trùng.
- Chỉ trả lời bình luận trong **48 giờ gần nhất**, trên 25 bài mới nhất + bài quảng cáo.
- Bình luận có từ khóa rủi ro (khiếu nại, bồi thường, lừa đảo, công nợ…) **không tự trả lời** mà đếm riêng để anh xử lý tay — đúng quy tắc "khiếu nại phải hỏi anh".

## Anh cần làm 2 việc (làm 1 lần duy nhất)

### Việc 1 — Lấy mã truy cập (token) của Trang

Token là "chìa khóa" để hệ thống được phép trả lời thay Trang. Tên nút trên Facebook có thể hơi khác do họ hay đổi giao diện.

1. Vào https://developers.facebook.com/apps → **Tạo ứng dụng** → chọn mục đích **"Quản lý mọi thứ trên Trang"** (Manage everything on your Page) → gắn với tài khoản doanh nghiệp (Business portfolio) đang giữ Trang.
2. Trong ứng dụng: **Cài đặt ứng dụng → Thông tin cơ bản** → ô *URL chính sách quyền riêng tư* điền
   `https://baovip9xyenlap12345-blip.github.io/lien-ket-tiktok/privacy.html` → Lưu → chuyển ứng dụng sang chế độ **Trực tiếp / Đã xuất bản (Live)**.
   *Bắt buộc: nếu để chế độ "Phát triển" thì câu trả lời chỉ mình anh thấy, khách không thấy.*
3. Vào https://business.facebook.com/settings → **Người dùng → Người dùng hệ thống** → **Thêm** (vai trò Quản trị viên).
4. Bấm **Gán tài sản**: chọn **Trang** bán hàng (bật toàn quyền) và chọn **Ứng dụng** vừa tạo.
5. Bấm **Tạo mã** → chọn ứng dụng → thời hạn **Không bao giờ hết hạn** → tick 4 quyền:
   `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`
   → **Tạo mã** → **sao chép** chuỗi mã dài.

Gán nhiều Trang ở bước 4 thì hệ thống tự trả lời cho **tất cả** các Trang đó.

> ⚠️ Mã này như mật khẩu của Trang. **Không gửi mã qua chat, Zalo hay email cho bất kỳ ai** (kể cả AI). Chỉ dán vào đúng ô ở Việc 2.

### Việc 2 — Dán mã vào GitHub

1. Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/settings/secrets/actions
2. Bấm **New repository secret** → Name gõ đúng: `FB_PAGE_TOKEN` → Secret: dán mã → **Add secret**.

Xong. Từ lần quét kế tiếp hệ thống tự chạy.

## Kiểm tra / chạy thử

Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/actions → chọn **"Tu dong tra loi binh luan Facebook"**:

- **Run workflow** → tick *Chay thu* → Run: chỉ đếm xem sẽ trả lời bao nhiêu bình luận, không đăng gì.
- Bấm vào một lần chạy bất kỳ để xem báo cáo: quét bao nhiêu bài, trả lời bao nhiêu, bao nhiêu bình luận cần anh xử lý tay.
- Nếu mã hỏng/hết hạn hoặc Facebook chặn vì nghi spam: lần chạy báo đỏ và GitHub gửi email cho anh.

## Chỉnh sửa (không cần biết code)

Sửa file `auto-reply/config.json` ngay trên GitHub (bấm biểu tượng bút chì):

| Mục | Ý nghĩa | Đang đặt |
|---|---|---|
| `reply_messages` | Nội dung trả lời. Thêm nhiều câu thì hệ thống xoay vòng (giảm nguy cơ Facebook coi là spam vì lặp y hệt). | 1 câu |
| `max_comment_age_hours` | Chỉ trả lời bình luận mới hơn số giờ này | 48 |
| `max_posts` | Quét bao nhiêu bài mới nhất | 25 |
| `max_replies_per_run` | Trần số câu trả lời mỗi lần quét | 40 |
| `skip_risk_keywords` | `true` = không tự trả lời bình luận có từ khóa rủi ro. Đổi `false` nếu anh muốn trả lời **mọi** bình luận. | true |
| `risk_keywords` | Danh sách từ khóa rủi ro | xem file |

## Tắt khẩn cấp / quay lui

- **Tắt ngay**: trang Actions → chọn workflow → nút **⋯ → Disable workflow**. Bật lại bằng **Enable workflow**.
- **Gỡ hẳn**: xóa secret `FB_PAGE_TOKEN` (hệ thống tự đứng im), và thu hồi mã ở Business Settings → Người dùng hệ thống.
- Hệ thống này nằm riêng trong thư mục `auto-reply/` + 1 file `.github/workflows/auto-reply.yml`, không đụng tới app chuyển video thành văn bản.

## Giới hạn cần biết

- Chỉ trả lời bình luận **gốc** của khách (không trả lời tiếp khi khách phản hồi lại câu trả lời của Trang — tránh vòng lặp cảm ơn qua lại).
- Bài quảng cáo: nếu mã thiếu quyền đọc bài quảng cáo, báo cáo sẽ ghi rõ và hệ thống vẫn trả lời ở bài thường.
- Chưa gửi tin nhắn riêng (inbox) cho người bình luận: việc đó cần Facebook duyệt ứng dụng. Muốn có ngay thì bật tính năng có sẵn, miễn phí của Meta: **Meta Business Suite → Hộp thư (Inbox) → Tự động hóa (Automations) → mẫu "Comment to message"** (chỉ làm được trên máy tính; mẫu này gửi tin nhắn riêng cho người bình luận có chứa từ khóa anh đặt, ví dụ "giá", "ib", "báo giá").
- TikTok, Shopee, Zalo OA, YouTube: chưa nằm trong bộ này (xem ghi chú trong phần bàn giao).

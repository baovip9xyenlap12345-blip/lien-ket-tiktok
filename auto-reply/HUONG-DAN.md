# Tự động trả lời bình luận trên fanpage — Bảo Quà Tặng

Khách bình luận **bất cứ nội dung gì** vào bài viết / bài quảng cáo của **bất kỳ fanpage nào** anh gán cho hệ thống, hệ thống tự trả lời ngay dưới bình luận đó:

> Cảm ơn Anh Chị đã quan tâm đến sản phẩm bên em, Anh Chị để lại SĐT hoặc liên hệ 0876123333

- **Chỉ trả lời trên fanpage** (dưới bình luận). Không gửi tin nhắn riêng vào Messenger.
- Chạy miễn phí trên GitHub, **5 phút quét 1 lần** (giờ cao điểm GitHub có thể trễ thêm vài phút). Không cần thuê máy chủ, không cần bật máy tính.
- Mỗi bình luận của khách chỉ được trả lời **1 lần** — chạy lại bao nhiêu lần cũng không trùng.
- Chỉ xử lý bình luận trong **48 giờ gần nhất**, trên 25 bài mới nhất + bài quảng cáo của mỗi fanpage.
- Bình luận có từ khóa rủi ro (khiếu nại, bồi thường, lừa đảo, công nợ…) **vẫn được trả lời như mọi bình luận khác**, nhưng báo cáo đếm riêng ở dòng "CẦN ANH XEM" để anh vào xử lý tay.

## Anh cần làm 2 việc (làm 1 lần duy nhất)

### Việc 1 — Lấy mã truy cập (token)

Token là "chìa khóa" để hệ thống được phép trả lời thay fanpage. Tên nút trên Facebook có thể hơi khác do họ hay đổi giao diện.

1. Vào https://developers.facebook.com/apps → **Tạo ứng dụng** → chọn mục đích **"Quản lý mọi thứ trên Trang"** (Manage everything on your Page) → gắn với tài khoản doanh nghiệp (Business portfolio) đang giữ các fanpage.
2. Trong ứng dụng: **Cài đặt ứng dụng → Thông tin cơ bản** → ô *URL chính sách quyền riêng tư* điền
   `https://baovip9xyenlap12345-blip.github.io/lien-ket-tiktok/privacy.html` → Lưu → chuyển ứng dụng sang chế độ **Trực tiếp / Đã xuất bản (Live)**.
   *Bắt buộc: nếu để chế độ "Phát triển" thì câu trả lời chỉ mình anh thấy, khách không thấy.*
3. Vào https://business.facebook.com/settings → **Người dùng → Người dùng hệ thống** → **Thêm** (vai trò Quản trị viên).
4. Bấm **Gán tài sản**: chọn **TẤT CẢ các fanpage** bán hàng (bật toàn quyền) và chọn **Ứng dụng** vừa tạo.
   *Gán fanpage nào thì hệ thống chạy cho fanpage đó. Sau này có fanpage mới chỉ cần gán thêm ở đây, không phải làm lại gì khác.*
5. Bấm **Tạo mã** → chọn ứng dụng → thời hạn **Không bao giờ hết hạn** → tick 4 quyền:
   `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`
   → **Tạo mã** → **sao chép** chuỗi mã dài.

> ⚠️ Mã này như mật khẩu của các fanpage. **Không gửi mã qua chat, Zalo hay email cho bất kỳ ai** (kể cả AI). Chỉ dán vào đúng ô ở Việc 2.

### Việc 2 — Dán mã vào GitHub

1. Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/settings/secrets/actions
2. Bấm **New repository secret** → Name gõ đúng: `FB_PAGE_TOKEN` → Secret: dán mã → **Add secret**.

Xong. Từ lần quét kế tiếp hệ thống tự chạy.

## Kiểm tra / chạy thử

Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/actions → chọn **"Tu dong tra loi binh luan Facebook"**:

- **Run workflow** → tick *Chay thu* → Run: chỉ đếm xem sẽ trả lời bao nhiêu bình luận, không đăng gì.
- Bấm vào một lần chạy bất kỳ để xem báo cáo. Dòng đầu ghi **"Số fanpage đang chạy: N"** kèm tên từng fanpage — thiếu fanpage nào tức là fanpage đó chưa được gán ở Việc 1, bước 4. Bên dưới là số liệu từng fanpage: quét bao nhiêu bài, trả lời bao nhiêu, bao nhiêu bình luận cần anh xem.
- Một fanpage bị lỗi riêng (ví dụ thiếu quyền) không làm dừng các fanpage khác; lần chạy đó báo đỏ để anh biết.
- Nếu mã hỏng/hết hạn hoặc Facebook chặn vì nghi spam: lần chạy báo đỏ và GitHub gửi email cho anh.

## Chỉnh sửa (không cần biết code)

Sửa file `auto-reply/config.json` ngay trên GitHub (bấm biểu tượng bút chì):

| Mục | Ý nghĩa | Đang đặt |
|---|---|---|
| `reply_messages` | Nội dung trả lời. Thêm nhiều câu thì hệ thống xoay vòng (giảm nguy cơ Facebook coi là spam vì lặp y hệt). | 1 câu |
| `max_comment_age_hours` | Chỉ xử lý bình luận mới hơn số giờ này | 48 |
| `max_posts` | Quét bao nhiêu bài mới nhất của mỗi fanpage | 25 |
| `max_replies_per_run` | Trần số bình luận trả lời mỗi lần quét, tính **riêng cho từng fanpage** | 40 |
| `max_run_minutes` | Mỗi lần quét chạy tối đa bao nhiêu phút; chưa xong thì lần sau làm tiếp, bắt đầu từ fanpage khác (xoay vòng) | 7 |
| `skip_risk_keywords` | `false` = trả lời mọi bình luận. Đổi `true` nếu anh muốn bình luận có từ khóa rủi ro để lại cho anh tự trả lời. | false |
| `risk_keywords` | Danh sách từ khóa rủi ro | xem file |
| `send_private_message` | `false` = chỉ trả lời trên fanpage. (Xem mục "Nếu sau này muốn nhắn tin riêng".) | false |

Chỉ muốn chạy cho một vài fanpage: vào Settings → Secrets and variables → Actions → tab **Variables** → tạo biến `FB_PAGE_IDS`, điền ID các fanpage cách nhau bằng dấu phẩy.

## Tắt khẩn cấp / quay lui

- **Tắt ngay**: trang Actions → chọn workflow → nút **⋯ → Disable workflow**. Bật lại bằng **Enable workflow**.
- **Gỡ hẳn**: xóa secret `FB_PAGE_TOKEN` (hệ thống tự đứng im), và thu hồi mã ở Business Settings → Người dùng hệ thống.
- Hệ thống này nằm riêng trong thư mục `auto-reply/` + 1 file `.github/workflows/auto-reply.yml`, không đụng tới app chuyển video thành văn bản.

## Giới hạn cần biết

- Chỉ trả lời bình luận **gốc** của khách (không trả lời tiếp khi khách phản hồi lại câu trả lời của fanpage — tránh vòng lặp cảm ơn qua lại).
- Bài quảng cáo: nếu mã thiếu quyền đọc bài quảng cáo, báo cáo sẽ ghi rõ và hệ thống vẫn chạy ở bài thường.
- Mới kiểm thử với "Facebook giả lập", chưa chạy với fanpage thật — lần đầu nên bấm *Chay thu* trước.

## Nếu sau này muốn nhắn tin riêng (đang TẮT)

Phần gửi tin nhắn Messenger cho người bình luận đã viết sẵn nhưng đang tắt theo yêu cầu "chỉ trả lời trên fanpage". Muốn bật: thêm quyền `pages_messaging` khi tạo mã, đổi `send_private_message` thành `true`. Lưu ý Facebook thường yêu cầu duyệt ứng dụng (App Review) mới cho nhắn tới mọi khách; nếu chưa đủ quyền, báo cáo sẽ ghi "TIN NHẮN RIÊNG CHƯA CHẠY" và hệ thống vẫn trả lời trên fanpage bình thường.

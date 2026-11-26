# Tự động nhắn tin + trả lời bình luận Facebook — Bảo Quà Tặng

Khách bình luận **bất cứ nội dung gì** vào bài viết / bài quảng cáo của **bất kỳ Trang nào** anh gán cho hệ thống, hệ thống tự làm 2 việc:

1. **Nhắn tin riêng vào Messenger** cho người vừa bình luận.
2. **Trả lời công khai** ngay dưới bình luận đó.

Nội dung (cả hai chỗ):

> Cảm ơn Anh Chị đã quan tâm đến sản phẩm bên em, Anh Chị để lại SĐT hoặc liên hệ 0876123333

- Chạy miễn phí trên GitHub, **5 phút quét 1 lần** (giờ cao điểm GitHub có thể trễ thêm vài phút). Không cần thuê máy chủ, không cần bật máy tính.
- Mỗi bình luận của khách chỉ được nhắn tin 1 lần và trả lời 1 lần — chạy lại bao nhiêu lần cũng không trùng.
- Chỉ xử lý bình luận trong **48 giờ gần nhất**, trên 25 bài mới nhất + bài quảng cáo của mỗi Trang.
- Bình luận có từ khóa rủi ro (khiếu nại, bồi thường, lừa đảo, công nợ…) **vẫn được trả lời như mọi bình luận khác**, nhưng báo cáo đếm riêng ở dòng "CẦN ANH XEM" để anh vào xử lý tay.

## Anh cần làm 2 việc (làm 1 lần duy nhất)

### Việc 1 — Lấy mã truy cập (token)

Token là "chìa khóa" để hệ thống được phép nhắn tin và trả lời thay Trang. Tên nút trên Facebook có thể hơi khác do họ hay đổi giao diện.

1. Vào https://developers.facebook.com/apps → **Tạo ứng dụng** → chọn mục đích **"Quản lý mọi thứ trên Trang"** (Manage everything on your Page) → gắn với tài khoản doanh nghiệp (Business portfolio) đang giữ các Trang. Trong ứng dụng, thêm tiếp sản phẩm / mục đích **Messenger** (để có quyền nhắn tin).
2. Trong ứng dụng: **Cài đặt ứng dụng → Thông tin cơ bản** → ô *URL chính sách quyền riêng tư* điền
   `https://baovip9xyenlap12345-blip.github.io/lien-ket-tiktok/privacy.html` → Lưu → chuyển ứng dụng sang chế độ **Trực tiếp / Đã xuất bản (Live)**.
   *Bắt buộc: nếu để chế độ "Phát triển" thì câu trả lời chỉ mình anh thấy, khách không thấy.*
3. Vào https://business.facebook.com/settings → **Người dùng → Người dùng hệ thống** → **Thêm** (vai trò Quản trị viên).
4. Bấm **Gán tài sản**: chọn **TẤT CẢ các Trang** bán hàng (bật toàn quyền) và chọn **Ứng dụng** vừa tạo.
   *Gán Trang nào thì hệ thống chạy cho Trang đó. Sau này có Trang mới chỉ cần gán thêm ở đây, không phải làm lại gì khác.*
5. Bấm **Tạo mã** → chọn ứng dụng → thời hạn **Không bao giờ hết hạn** → tick 5 quyền:
   `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`, `pages_messaging`
   → **Tạo mã** → **sao chép** chuỗi mã dài.

> ⚠️ Mã này như mật khẩu của các Trang. **Không gửi mã qua chat, Zalo hay email cho bất kỳ ai** (kể cả AI). Chỉ dán vào đúng ô ở Việc 2.

### Việc 2 — Dán mã vào GitHub

1. Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/settings/secrets/actions
2. Bấm **New repository secret** → Name gõ đúng: `FB_PAGE_TOKEN` → Secret: dán mã → **Add secret**.

Xong. Từ lần quét kế tiếp hệ thống tự chạy.

## Tin nhắn riêng — điều cần biết trước

Facebook quản phần nhắn tin chặt hơn phần trả lời bình luận:

- Quyền nhắn tin (`pages_messaging`) ở mức mặc định thường **chỉ nhắn được cho người có vai trò trong ứng dụng** (tức là chính anh). Muốn nhắn cho **mọi khách** thì ứng dụng phải được Facebook duyệt quyền này ở mức "Nâng cao" (App Review, thường kèm xác minh doanh nghiệp). *Em chưa đối chiếu được điểm này với tài liệu Meta trong lúc dựng, nên cách chắc nhất là xem báo cáo sau lần chạy đầu.*
- Báo cáo mỗi lần chạy ghi rõ: "Đã gửi tin nhắn riêng: N". Nếu chưa đủ quyền, báo cáo ghi **"TIN NHẮN RIÊNG CHƯA CHẠY"** kèm lý do — khi đó hệ thống **vẫn trả lời công khai bình thường**, không mất khách.
- Mỗi bình luận Facebook chỉ cho nhắn riêng **1 tin**, trong vòng 7 ngày. Muốn nhắn tiếp phải đợi khách trả lời.

**Đường tắt không cần duyệt ứng dụng:** bật tính năng có sẵn, miễn phí của Meta cho từng Trang: **Meta Business Suite → Hộp thư (Inbox) → Tự động hóa (Automations) → mẫu "Comment to message"** (làm trên máy tính), dán cùng nội dung ở trên. Lưu ý mẫu này chạy theo từ khóa anh đặt (ví dụ "giá", "ib", ".", "báo giá"), không phải mọi bình luận. Nếu bật mẫu này thì đặt `send_private_message` thành `false` trong `config.json` để khách không nhận 2 tin.

## Khách bấm vào quảng cáo → tự động nhắn tin

Phần này **không làm bằng hệ thống ở đây được**, vì quy định của Messenger: Trang không được nhắn trước cho người chưa nhắn gì. Khi khách bấm quảng cáo, Facebook mở khung chat với **lời chào và câu hỏi gợi ý do anh soạn sẵn trong quảng cáo**; khách chạm 1 cái là thành tin nhắn, lúc đó tin trả lời tự động mới được gửi. Cài 2 chỗ, đều là tính năng có sẵn của Meta:

1. **Trong từng quảng cáo** (Trình quản lý quảng cáo → mục tiêu *Tin nhắn / Tương tác* → nơi nhận *Messenger* → ở cấp quảng cáo, mục **Mẫu tin nhắn**): soạn lời chào + 1–2 câu hỏi gợi ý (ví dụ "Tôi muốn nhận báo giá"). *Sửa quảng cáo đang chạy có thể khiến Facebook duyệt lại và ảnh hưởng phân phối, nên áp dụng cho quảng cáo mới hoặc anh chủ động chọn lúc sửa.*
2. **Cho từng Trang** (Meta Business Suite → Hộp thư → Tự động hóa → **Trả lời tức thì / Instant reply**): dán nội dung ở trên. Từ đó ai nhắn tin lần đầu cho Trang (kể cả từ quảng cáo) đều được trả lời ngay.

## Kiểm tra / chạy thử

Mở https://github.com/baovip9xyenlap12345-blip/lien-ket-tiktok/actions → chọn **"Tu dong tra loi binh luan Facebook"**:

- **Run workflow** → tick *Chay thu* → Run: chỉ đếm xem sẽ xử lý bao nhiêu bình luận, không nhắn và không đăng gì.
- Bấm vào một lần chạy bất kỳ để xem báo cáo theo từng Trang: quét bao nhiêu bài, trả lời bao nhiêu, nhắn tin bao nhiêu, bao nhiêu bình luận cần anh xem.
- Nếu mã hỏng/hết hạn hoặc Facebook chặn vì nghi spam: lần chạy báo đỏ và GitHub gửi email cho anh.

## Chỉnh sửa (không cần biết code)

Sửa file `auto-reply/config.json` ngay trên GitHub (bấm biểu tượng bút chì):

| Mục | Ý nghĩa | Đang đặt |
|---|---|---|
| `reply_messages` | Nội dung trả lời công khai. Thêm nhiều câu thì hệ thống xoay vòng (giảm nguy cơ Facebook coi là spam vì lặp y hệt). | 1 câu |
| `send_private_message` | `true` = nhắn tin riêng cho người bình luận | true |
| `private_messages` | Nội dung tin nhắn riêng. Để trống `[]` = dùng chung nội dung trả lời công khai. | trống |
| `max_comment_age_hours` | Chỉ xử lý bình luận mới hơn số giờ này | 48 |
| `max_posts` | Quét bao nhiêu bài mới nhất của mỗi Trang | 25 |
| `max_replies_per_run` | Trần số bình luận xử lý mỗi lần quét (tính chung các Trang) | 40 |
| `skip_risk_keywords` | `false` = trả lời mọi bình luận. Đổi `true` nếu anh muốn bình luận có từ khóa rủi ro để lại cho anh tự trả lời. | false |
| `risk_keywords` | Danh sách từ khóa rủi ro | xem file |

Chỉ muốn chạy cho một vài Trang: vào Settings → Secrets and variables → Actions → tab **Variables** → tạo biến `FB_PAGE_IDS`, điền ID các Trang cách nhau bằng dấu phẩy.

## Tắt khẩn cấp / quay lui

- **Tắt ngay**: trang Actions → chọn workflow → nút **⋯ → Disable workflow**. Bật lại bằng **Enable workflow**.
- **Gỡ hẳn**: xóa secret `FB_PAGE_TOKEN` (hệ thống tự đứng im), và thu hồi mã ở Business Settings → Người dùng hệ thống.
- Hệ thống này nằm riêng trong thư mục `auto-reply/` + 1 file `.github/workflows/auto-reply.yml`, không đụng tới app chuyển video thành văn bản.

## Giới hạn cần biết

- Chỉ xử lý bình luận **gốc** của khách (không trả lời tiếp khi khách phản hồi lại câu trả lời của Trang — tránh vòng lặp cảm ơn qua lại).
- Bài quảng cáo: nếu mã thiếu quyền đọc bài quảng cáo, báo cáo sẽ ghi rõ và hệ thống vẫn chạy ở bài thường.
- Mới kiểm thử với "Facebook giả lập", chưa chạy với Trang thật — lần đầu nên bấm *Chay thu* trước.
- TikTok, Shopee, Zalo OA, YouTube: chưa nằm trong bộ này.

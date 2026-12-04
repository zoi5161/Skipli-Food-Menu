# Tiến độ

## Phase 0: Khung dự án (18-11-2026)

- Tạo dự án Next.js 16 chạy ở cổng 3300, kèm Tailwind cho giao diện.
- Cài database Postgres chạy bằng Docker (cổng 5433) và Prisma để làm việc với database; trang chủ tạm hiện trạng thái kết nối.
- Viết hướng dẫn chạy (`README.md`) và file cấu hình mẫu `.env.example` (không có giá trị thật).

## Phase 1: Đăng nhập và nhập menu (18-11-2026)

- Chủ quán đăng nhập bằng link gửi qua email (không mật khẩu, link dùng 1 lần, hết hạn 15 phút); lần đầu đặt tên quán là có link riêng.
- Trang Menu: danh mục (có giờ phục vụ, hiện kèm giờ), món (giá, mô tả, nhãn chay/không gluten…, dị ứng A/B/C, extra), kéo thả để sắp xếp, sửa giá và bấm "Hết món" ngay trong danh sách, dùng tốt trên điện thoại.
- Có quán demo "Lantern & Ladle" (quán giả) và bộ kiểm tra tự động chạy trên khung máy tính lẫn điện thoại.

## Phase 2: Trang menu cho khách và cài đặt trang (18-11-2026)

- Trang menu công khai `/@ten-quan` cho điện thoại: logo, nút Gọi/Chỉ đường, danh mục kèm giờ phục vụ, lọc món theo chế độ ăn, bấm món để xem chi tiết (extra, dị ứng), bản đồ và bảng mã dị ứng. Trang tắt hoặc link sai thì báo "chưa mở".
- Trang Cài đặt: thông tin quán, địa chỉ, bật/tắt trang, đổi link, màu nhấn, SEO và sitemap, các nút liên hệ (gọi, WhatsApp, email, link riêng, chỉ đường) và chọn 2 nút ở đầu trang.
- Trang khách có lưu đệm để mở nhanh; chủ quán sửa gì (giá, hết món, bật/tắt) thì khách thấy ngay ở lần tải tiếp theo.

## Phase 3: Mã QR (19-11-2026)

- Mã QR của quán hiện ở Dashboard và Settings → Page, tải được PNG (1200×1200, để in) và SVG (nét ở mọi cỡ, gửi tiệm in).
- Link trong mã có dấu `?src=qr` để sau này đếm được bao nhiêu khách vào bằng cách quét mã.
- Kiểm tra tự động: Chrome quét được mã (cả ảnh trên màn hình lẫn file PNG tải về) và mở ra đúng trang menu.

## Chọn kiểu menu (19-11-2026)

- Chủ quán chọn kiểu trang menu ở Settings → Design: **Modern** (thẻ món, dải màu, hợp quán có ảnh) hoặc **Classic** (giống menu in giấy: chữ có chân, tên món ….. giá). Đổi kiểu không mất dữ liệu, khách thấy ngay.
- Mỗi kiểu là một bộ giao diện riêng, phần dữ liệu và tính năng (lọc món, chi tiết món, bản đồ, nút liên hệ) dùng chung, nên sau này thêm template mới chỉ cần thêm một file giao diện.
- Màu chủ đạo chuyển sang cùng tab Design.

## Nâng cấp giao diện trang menu (19-11-2026)

- Trang khách kiểu Modern làm lại theo hướng 1FoodMenu: ảnh bìa lớn, logo, nút chia sẻ, thanh danh mục dính trên đầu có ô tìm món và bộ lọc, mục "Chef's picks" có ảnh, món 2 cột kèm ảnh, cột bên phải hiện "Open now / Closed", giờ hôm nay, địa chỉ. Bên dưới có ẩn món theo dị ứng, bản đồ + giờ mở cửa 7 ngày, giới thiệu quán kèm ảnh, danh sách liên hệ. Kiểu Classic làm lại giống menu giấy cao cấp (tên quán chữ lớn, bảng giờ bên phải, món 2 cột).
- Chủ quán tải được logo, ảnh bìa, tối đa 6 ảnh giới thiệu và ảnh từng món (ảnh tự thu nhỏ trước khi gửi); nhập giờ mở cửa từng ngày (kể cả mở qua nửa đêm), ghi chú đường đi; đánh dấu món "Chef's pick".
- Quán demo có ảnh thật (Unsplash, miễn phí bản quyền), logo, giờ mở cửa. Ảnh hiện lưu trên máy; khi đưa lên mạng (Phase 6) sẽ chuyển sang kho ảnh online.

## Phase 4: Ghi nhận lượt xem và lượt bấm món (19-11-2026)

- Mỗi lần khách mở menu được ghi lại: giờ xem, nguồn vào (quét QR, Instagram, Facebook, Google, link trực tiếp, trang khác), loại máy (điện thoại, máy tính bảng, máy tính) và thành phố / bang / quốc gia (lấy từ máy chủ khi chạy thật). Mỗi lần khách bấm xem chi tiết món cũng được ghi lại.
- Không lưu địa chỉ IP: chỉ lưu một mã băm đổi mỗi ngày, đủ để đếm "bao nhiêu khách khác nhau trong ngày" nhưng không theo dõi được một người qua nhiều ngày.
- Chống đếm sai: bỏ qua bot Google, công cụ xem trước link (WhatsApp, Facebook, Slack…) và lượt xem của chính chủ quán; mỗi khách chỉ tính 1 lượt xem trong 30 phút, 1 lượt bấm mỗi món trong 5 phút, tối đa 200 sự kiện mỗi ngày.

## Phase 5: Trang thống kê cho chủ quán (19-11-2026)

- Trang Stats mới: tổng lượt xem, số khách, lượt bấm món, lượt quét QR (so với kỳ trước), biểu đồ lượt xem theo ngày (7 / 30 / 90 ngày) và theo giờ trong ngày (giờ đông khách, ngày đông nhất), món được xem nhiều nhất kèm ảnh, khách đến từ đâu (QR, Google, Instagram…), dùng điện thoại hay máy tính, ở thành phố nào. Trang Dashboard có ô tóm tắt 7 ngày.
- Ngày và giờ tính theo múi giờ của quán (chọn ở Settings → Location & hours). Biểu đồ rê chuột / chạm để xem số, có nút xem dạng bảng, dùng tốt trên điện thoại.
- Quán demo có số liệu giả 90 ngày để xem thử. Trang Stats mở trong khoảng 0,1 giây với vài nghìn lượt xem.

## Phase 5 mở rộng: Bản đồ vị trí khách (19-11-2026)

- Trang Stats có bản đồ "Where guests are": mỗi thành phố có khách là một chấm tròn (càng nhiều lượt xem càng to), chạm/rê chuột để xem số. Ba chế độ: Nearby (tự phóng to vùng nhiều khách, ghi tên thành phố), United States (các bang) và World (tô màu nước theo số lượt xem).
- Vị trí lấy theo nhà mạng của khách (không phải GPS, không hỏi quyền), chỉ ở cấp thành phố: tọa độ làm tròn ~10 km, không lưu IP, chỉ hiện tổng theo thành phố.
- Dữ liệu bản đồ chỉ tải ở trang Stats của chủ quán, trang menu của khách không chậm đi. Quán demo có khách ở 17 thành phố (có khách du lịch nước ngoài) để xem thử.

## Phase 6: Chuẩn bị đưa lên mạng (20-11-2026)

- Gửi email đăng nhập thật qua Resend (email có nút đăng nhập, link dùng 1 lần, hết hạn 15 phút); cấu hình sẵn cho Vercel + Neon (tự cập nhật database khi đưa code mới lên), dọn dữ liệu cũ mỗi ngày, thêm các lớp bảo mật cho trang.
- Chạy thử tải bản chạy thật trên máy: 50 khách cùng lúc mở menu, 0 lỗi, khoảng 145 lượt mở trang mỗi giây trên một máy; ghi lượt xem khoảng 850 lần mỗi giây, trả lời trong khoảng 0,03 giây. Trang menu nặng khoảng 20 KB.
- Viết hướng dẫn từng bước tạo tài khoản và đưa app lên mạng (docs/trien-khai.md).
- Kho ảnh theo chuẩn S3 (đề xuất Cloudflare R2: không tính tiền gửi ảnh cho khách); đổi sang Backblaze B2 hay Amazon S3 chỉ cần đổi khóa. Đã chạy thử toàn bộ với một kho S3 giả lập trên máy: tải ảnh, xóa ảnh, trang khách hiện ảnh đúng.

## Giá theo cỡ (23-11-2026)

- Món có thể có nhiều cỡ với giá riêng (Small / Large, Glass / Bottle, 6 / 12 miếng…, tối đa 6 cỡ). Chủ quán bật "Sizes" trong form món; nhập thiếu tên, thiếu giá hay trùng tên thì báo ngay.
- Trang khách: 2 cỡ hiện từng giá ("Glass $4.50 · Pitcher $14.00", kiểu Classic dùng dấu "/"), nhiều cỡ hơn hiện "from $3.50"; bấm vào món thấy bảng giá từng cỡ. Danh sách món của chủ quán hiện "from $x".
- Quán demo có món theo cỡ: Pancakes, Lemonade, Cold Brew, Hibiscus Tea.

## Nhập menu từ ảnh và logo (23-11-2026)

- Nút "Scan paper menu" trong trang Menu: chủ quán chụp hoặc chọn ảnh menu giấy (tối đa 4 trang), AI đọc ra danh mục, món, giá và giá theo cỡ; chủ quán xem lại, sửa tên/giá, bỏ món sai rồi mới thêm vào menu. Món vào đúng danh mục cùng tên nếu đã có.
- Dùng AI chung với Skipli Content theo bộ kit (Gemini, quá tải thì chuyển Groq; không qua GoClaw). Giới hạn 30 lần đọc mỗi quán mỗi ngày để giữ hạn mức miễn phí.
- Gắn logo Skipli: icon tab trình duyệt, đầu trang quản lý, trang đăng nhập, trang chủ, email đăng nhập, dòng "Made with" cuối menu.
- Chạy thử AI thật với ảnh menu quán phở mẫu: đọc đúng 9/9 món, giá, giá theo cỡ (Regular / Large), mô tả và dấu tiếng Việt; từ lúc chọn ảnh đến lúc hiện màn hình xem lại khoảng 30 giây. Đã giới hạn thời gian chờ mỗi model AI để chủ quán không phải chờ lâu khi một model bị treo.

## Thêm 4 quán demo (23-11-2026)

- Thêm 4 quán giả theo loại quán phổ biến ở Mỹ, mỗi quán có ảnh món, logo, giờ mở cửa, giá theo cỡ và số liệu thống kê 90 ngày: **Casa Lupita Taqueria** (taco Mexico, San Antonio), **Pho Saigon Corner** (phở, Little Saigon California, kiểu menu Classic), **Brick Oven Pizza Co.** (pizza, Brooklyn), **Morning Grind Café** (cà phê, Denver).
- Mỗi quán có một tài khoản riêng để thử trang quản lý (danh sách trong README). Dữ liệu demo gom vào một file, thêm quán mới chỉ cần thêm một khối dữ liệu.
- Sửa kiểu menu Classic: món có nhiều cỡ (Regular / Large) hiện giá trên dòng riêng dưới tên món, không còn tràn khỏi màn hình điện thoại.

## 6 kiểu menu cho chủ quán chọn (23-11-2026)

- Thêm 4 kiểu menu mới, tổng cộng 6 kiểu: **Modern**, **Classic**, **Bold** (chữ to đậm, giá trong ô màu, hợp quán taco/food truck), **Grid** (lưới ảnh 2 cột kiểu Instagram, hợp cafe/tiệm bánh), **Dark** (nền tối sang trọng, hợp pizza/bar), **Simple** (chữ đen trắng cỡ lớn, không cần ảnh, giống menu chữ của SinglePlatform). Mỗi kiểu ghi rõ "hợp với loại quán nào".
- Settings → Design có khung điện thoại **xem thử ngay menu thật của quán** với kiểu và màu đang chọn; khách vẫn thấy kiểu cũ cho tới khi chủ quán bấm "Use this style". Trên điện thoại có nút xem toàn màn hình.
- Các quán demo dùng mỗi quán một kiểu để demo ngay: taco (Bold), phở (Classic), pizza (Dark), cafe (Grid). Đã kiểm tra cả 6 kiểu trên điện thoại và máy tính: đủ món, mở chi tiết món, không tràn màn hình.

## Dùng chung dữ liệu giữa máy và bản trên mạng (24-11-2026)

- App trên máy có thể dùng chung database và kho ảnh với bản trên mạng: thêm hoặc sửa món trên máy thì link trên mạng cập nhật gần như ngay (thử thật: khoảng 0,3 giây). Mã QR và link menu ở trang quản lý trên máy trỏ về link trên mạng.
- Chuyển qua lại bằng một lệnh (`npm run env:shared` / `npm run env:local`). Có chốt an toàn: lệnh nạp lại quán demo và bộ kiểm tra tự động không chạy trên dữ liệu thật nếu không cho phép rõ ràng.
- Chuẩn bị đưa app lên mạng với dịch vụ không cần thẻ: Neon (database), Supabase (kho ảnh), Resend (email đăng nhập), Vercel (web). Ẩn nút "N" của chế độ chạy thử khi demo.
- Khi chuyển trang trong trang quản lý: mục vừa bấm ở menu bên trái có vòng xoay nhỏ, và trang đang tải hiện ô "Loading your menu…" (hoặc "Loading stats…", "Loading settings…") phía trên khung chờ. Trang menu của khách cũng hiện "Loading menu…" khi mạng chậm.
- Trang quản lý giữ lại các trang đã mở 5 phút: quay lại Dashboard, Menu, Stats hiện ngay (khoảng 0,1 giây) thay vì tải lại. Thêm nút "Refresh" trên thanh trên cùng để lấy số liệu mới nhất; lưu thay đổi thì app vẫn tự làm mới. Sửa lỗi kèm theo: chủ quán mới tạo quán xong được đưa thẳng vào trang Menu.
- Quán demo Casa Lupita Taqueria có ảnh cho đủ 21 món (thêm 16 ảnh: taco ăn sáng, al pastor, enchiladas, quesadilla, nachos guacamole, bắp nướng, horchata, nước hibiscus…), dùng để demo.
- Sửa giao diện: giá theo cỡ ở mục Chef's picks không còn tràn sang ô bên cạnh (tự xuống dòng giữa các cỡ); rê chuột lên mọi nút đều hiện bàn tay, nút đang khóa hiện dấu cấm.
- Ô "Page status" ở Dashboard có nút gạt bật/tắt trang khách ngay tại chỗ. Bật thì lưu luôn; tắt thì hỏi lại một lần ("Turn off" / "Keep it live") để tránh lỡ tay làm khách không mở được menu.
- Đổi sang logo Skipli mới (chữ S đỏ, nền trong suốt) ở đầu trang, trang đăng nhập, trang chủ, email đăng nhập, dòng "Made with" cuối menu; icon tab trình duyệt và icon khi thêm vào màn hình iPhone (nền trắng).
- Settings → Design: khung điện thoại xem thử chỉ tải menu một lần; bấm đổi kiểu hay màu thì đổi ngay trong khoảng 0,1 giây (trước đây mỗi lần đổi phải tải lại cả trang, mất vài giây).

## Studio cho nhân viên Skipli, thay khâu workflow tạo menu (25-11-2026)

- App chuyển thành công cụ cho nhân viên Skipli quản lý nhiều nhà hàng. Thanh trên cùng có **Restaurants** (danh sách quán: tìm theo tên hoặc thành phố, lọc "No menu yet" / "Live", thêm quán nhanh) và **Import CSV** (nhập nhiều quán một lần từ file Excel / Google Sheets, xem trước từng dòng, dòng lỗi bị bỏ, quán đã có thì không nhập trùng, tự đoán múi giờ theo bang). Bấm vào một quán thì có các mục Overview · Menu · Stats · Settings như trước.
- Tải **menu PDF** (nhiều trang, tới 4 MB) hoặc ảnh: AI đọc ra danh mục, món, giá (thử thật: menu PDF 15 món đọc đủ trong khoảng 4 giây), thay vì chờ workflow 12–24 giờ. Nhân viên xem lại, sửa rồi mới thêm.
- Mỗi quán có **mã menu** (dạng `9d5df48e-0822-...`) kèm nút Copy, để dán vào Skipli Now. Link `/api/menus/<mã>` trả dữ liệu món dạng JSON. Mã giữ nguyên khi sửa menu, nên chỉ cần dán một lần. Danh sách nhân viên ghi trong biến `STAFF_EMAILS`; người không phải nhân viên chỉ thấy quán của mình.

## Bulk upload, PDF tới 20 MB, lịch sử menu (26-11-2026)

- Trang **Bulk upload**: chọn nhiều file menu một lúc, app tự gợi ý quán theo tên file (ví dụ `casa-lupita-menu.pdf` → Casa Lupita Taqueria). AI đọc **phía sau trên máy chủ**, đóng trang vẫn chạy; mỗi file hiện "Đang đọc", "Chờ duyệt" hoặc "Lỗi" (có nút thử lại). Danh sách quán có lọc **To review**, bấm **Review** để xem lại món rồi thêm vào menu.
- Nhận menu PDF tới **20 MB** (trước đây 4 MB): trình duyệt tải file thẳng lên kho, file lớn được gửi cho Gemini qua kho file của Gemini. Thử thật: PDF 16 MB đọc đủ 15 món trong khoảng 22 giây.
- **Lịch sử menu** (tab History trong Menu): app tự lưu bản menu cũ trước mỗi lần thêm món từ file, thay cả menu hoặc khôi phục; xem lại và bấm **Restore** để quay về. Khi duyệt có thêm lựa chọn **"Replace the whole menu"**; món trùng tên giữ ảnh và số lượt bấm.

## Duyệt menu nhanh hơn, AI gợi ý nhãn (27-11-2026)

- Màn hình duyệt menu so sánh với menu đang có: mỗi món ghi **New**, **Price changed $4.50 → $4.75** hoặc **No change**; có nút "Show changes only" để chỉ xem chỗ thay đổi. Khi thay cả menu, hiện danh sách món sẽ bị xóa.
- Nhắc kiểm tra món **thiếu giá** hoặc **giá $0** (tô vàng, đếm ở đầu màn hình), không chặn việc lưu.
- Nút **"Suggest tags with AI"** ở tab Items: AI đọc tên và mô tả món, gợi ý nhãn (Vegetarian, Vegan, Spicy…) và chất gây dị ứng (Gluten, Dairy, Shellfish…). Nhân viên bỏ tick gợi ý sai rồi bấm Apply; nhãn món đã có được giữ nguyên.

## Nhóm tùy chọn cho món, chuyển qua lại với Woflow (28-11-2026)

- Món có thêm **nhóm tùy chọn** (Woflow gọi là "modifier"): ví dụ "Choose a protein" (chọn 1: chicken, tofu, beef +$2), "Add toppings" (chọn tối đa 3, mỗi topping +$0.75). Sửa ngay trong hộp thoại món; khách thấy trong chi tiết món. Lịch sử menu, thay cả menu và khôi phục đều giữ nhóm tùy chọn.
- AI đọc menu PDF / ảnh giờ đọc được cả nhóm tùy chọn in trên menu (thử thật: đọc đúng protein, topping, nóng/đá kèm giá cộng thêm).
- **Xuất menu đúng định dạng Woflow** theo mã menu (`/api/menus/<mã>?format=woflow`): cùng cấu trúc file JSON Woflow mà Skipli Now đang đọc (danh mục, món, Size Choice, nhóm tùy chọn, giờ phục vụ). Nút **Upload menu** nhận cả file JSON Woflow: thử với file Woflow thật leader gửi, đọc đúng 82 món, 64 món có cỡ, 118 nhóm tùy chọn.

## Sửa lỗi đọc menu PDF (01-12-2026)

- Sửa lỗi "No dish could be read" khi AI trả kết quả bị thiếu dấu đóng ngoặc hoặc bị cắt giữa chừng: app tự sửa và vẫn lấy được các món đọc đủ (thử lại với câu trả lời lỗi thật: đọc đủ 13 món).
- Khi AI đang quá tải, Bulk upload chờ 20 giây rồi mới thử lại file đó, không báo lỗi ngay.

## Rà soát lỗi và làm đẹp giao diện (01-12-2026)

- Rà toàn bộ 19 trang trên máy tính và điện thoại: không có lỗi trình duyệt, không trang nào tràn màn hình. Sửa: trên điện thoại thanh trên cùng hiện đủ Restaurants · Bulk upload · Import CSV (trước bị che 2 mục); các thanh tab vuốt ngang có mép mờ để biết còn tab; tên app thống nhất "Skipli Menu"; trang chủ đưa người đã đăng nhập vào thẳng danh sách quán.
- Danh sách quán có 4 ô số liệu bấm để lọc (Tất cả · Chờ duyệt · Chưa có menu · Đang mở), nhãn trạng thái có màu; thanh trên cùng hiện email người đang đăng nhập và nhãn "Staff".
- Bulk upload kéo thả được file vào khung và có thanh tiến độ khi tải; danh sách món ghi rõ "2 sizes", "1 option group" dưới tên món.

## Rà soát lần hai: chặn quán trùng, trang lỗi, menu trống (02-12-2026)

- Thêm quán hoặc Import CSV không còn tạo quán trùng: ô "Add a restaurant" báo quán đã có kèm nút mở quán đó (hoặc "Add anyway"); màn hình xem trước CSV ghi rõ "Already in Studio" và "Same as row N", số trên nút Import đếm đúng.
- Quán chưa có menu hiện khung lớn để kéo thả file menu, đọc ngay; danh sách món gắn nhãn vàng "No price" cho món thiếu giá hoặc giá $0. Link quán sai hiện trang lỗi có nút quay lại danh sách.
- Trên điện thoại: 3 nút ở trang Menu gọn trong một hàng, tên món ở màn hình duyệt không bị che. Bỏ nhãn "FREE" cạnh tên quán; trang khách không ghi lặp tên thành phố.

## Xem file gốc khi duyệt, mời chủ quán, nhật ký đổi giá (02-12-2026)

- Màn hình duyệt món chia hai cột: file menu gốc (PDF hoặc ảnh) bên trái, danh sách món AI đọc bên phải, để so tên và giá mà không phải mở file riêng. Có cả với file từ Bulk upload; trên điện thoại bấm "Show original file" để xem.
- Mời chủ quán tự sửa menu: ở Overview, nhân viên nhập email chủ quán và bấm "Invite owner". Chủ quán đăng nhập bằng email đó, chỉ thấy quán của mình (không thấy mã menu, Bulk upload, Import CSV), tự đổi giá, bật hết món; Skipli Now nhận giá mới qua mã menu. Nhân viên gỡ quyền được bất cứ lúc nào.
- Nhật ký đổi giá ở tab History: mỗi lần đổi giá (sửa nhanh, sửa món, thay cả menu, khôi phục) ghi lại ai đổi, lúc nào, món / cỡ nào, giá cũ → giá mới; tìm theo tên món hoặc người đổi. Thêm bảng PriceChange trong database (Vercel tự tạo khi deploy).

## Gợi ý quán khi gõ tên, duyệt nhanh ở Bulk upload (03-12-2026)

- Ô "Add a restaurant" gợi ý quán thật khi gõ tên (từ 3 chữ), dùng dữ liệu OpenStreetMap: miễn phí, không cần key. Chọn một quán (chuột hoặc phím mũi tên) thì tự điền tên, thành phố, bang, và lưu kèm địa chỉ, mã bưu điện, số điện thoại, website (nếu bản đồ có), link Google Maps, múi giờ. Chỉ lấy quán ăn ở Mỹ. Quán không có trong gợi ý thì gõ tên như cũ.
- Bulk upload có nút "Approve N clean files": thêm thẳng vào menu những file đã đọc xong mà quán chưa có món và không món nào thiếu giá. File có món thiếu giá ghi rõ "N dishes need a price"; quán đã có menu thì phải mở Review để chọn thêm vào hay thay cả menu. Máy chủ kiểm tra lại từng file khi bấm (hai file cùng một quán: chỉ thêm file đầu).

## Màn hình sửa giá cho chủ quán, báo đổi giá, xuất CSV (04-12-2026)

- Chủ quán bấm Menu là vào màn hình **Prices** gọn: chỉ tên món, ô giá (sửa được từng cỡ) và công tắc hết món, chữ to dễ bấm trên điện thoại; muốn sửa đầy đủ thì bấm "Full menu editor". Chủ quán không còn thấy nút AI gợi ý nhãn, và chỉ tải menu bằng AI khi menu còn trống (máy chủ cũng chặn), để không tốn lượt AI dùng chung hay lỡ thay cả menu.
- Danh sách quán của nhân viên có nhãn tím **"Owner changed N prices"** khi chủ quán tự đổi giá trong 7 ngày qua, bấm vào là tới nhật ký đổi giá. Nút **Export CSV** tải danh sách quán (đúng bộ lọc đang xem) kèm mã menu, link trang menu và link dữ liệu cho Skipli Now; file nhập lại được ở Import CSV.
- Sửa lỗi nhỏ: người đã đăng nhập mở trang Sign in thì vào thẳng Studio; chủ quán chỉ có một quán không còn thấy link "All restaurants". Trên điện thoại, ô thêm quán gọn còn 2 hàng và 4 ô số liệu nằm một hàng.

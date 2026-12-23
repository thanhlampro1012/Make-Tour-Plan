# Ghi chú cho người sửa mã

Phần này là quy tắc dữ liệu và đồng bộ. Cách dùng app xem ở [README chính](../README.md).

## Dữ liệu & đồng bộ

### GitHub Pages

Ở chế độ khách, mỗi trình duyệt có kho lịch và bản nháp riêng. Khi đăng nhập Google, Firestore cập nhật bản lưu theo tài khoản và báo về các thiết bị đang mở. Nếu hai thiết bị sửa từ cùng một phiên bản, ứng dụng giữ bản nháp và yêu cầu xử lý xung đột. Khi trình duyệt hết dung lượng, bạn có thể xuất JSON để giữ dữ liệu.

Để chuyển dữ liệu: ở bản cũ chọn xuất JSON; ở bản mới chọn **Nhập dữ liệu**, kiểm tra bản xem trước, rồi chọn thêm mới hoặc thay thế theo nhu cầu. Bản sao JSON có thể chứa ghi chú, mã đặt chỗ và chi phí riêng; chỉ chia sẻ khi bạn muốn chia sẻ những thông tin đó. Chức năng xuất văn bản rút gọn thích hợp hơn nếu chỉ cần gửi lịch trình.

### Sites theo tài khoản

`travel_states` lưu một tài liệu JSON cho từng người dùng đã xác thực. GET/PUT `/api/trips` yêu cầu danh tính ChatGPT hợp lệ và header `X-Expected-User-Id` trùng danh tính đó. Sai danh tính trả `403 identity_changed` trước khi chạm dữ liệu. Header này là kiểm tra nhất quán, không thay thế xác thực máy chủ. Mỗi lần lưu dùng revision để tránh ghi đè giữa thiết bị; SQL cập nhật có điều kiện là nguyên tử. Bản nháp xung đột luôn giữ revision gốc. Không tự hợp nhất các xung đột: xuất JSON, tải lại bản máy chủ, rồi nhập bản nháp như một chuyến mới nếu cần.

Bản nháp theo từng trang dùng khóa riêng, tách khỏi bộ đệm sạch chỉ cập nhật sau khi máy chủ xác nhận. Tab khác lưu thành công không được xóa bản đang sửa. Tải lại chỉ bỏ bản hiện tại sau khi có phản hồi hợp lệ. Khi bộ nhớ trình duyệt bị từ chối, app báo rõ và cho phép tải JSON. Bản nháp từ phiên khác có thể xem thông tin và tải xuống để phục hồi, hoặc chủ động bỏ đúng bản đang hiển thị. Một bản bị thay đổi trong lúc cửa sổ xác nhận mở sẽ không bị xóa. Hàm thay đổi tại client cũng kiểm tra snapshot hiện tại trước khi ghi. Chưa có đồng biên tập thời gian thực hoặc tự hợp nhất thay đổi giữa người dùng.

Nếu không có danh tính (bản xem thử), chỉ lưu trong trình duyệt và hiển thị rõ trạng thái. Khi dữ liệu máy chủ chưa đọc được, không tạo bản ghi mới đè lên dữ liệu cũ. Khi tài khoản chưa có chuyến nào, một lịch mẫu Đà Lạt 3 ngày được thêm. Giá, thời gian, dịch vụ và đặt chỗ trong mẫu đều chỉ minh họa.

Tiền tệ: VND. Chi phí thực tế `null` nghĩa là chưa ghi, số `0` nghĩa là miễn phí. Dự kiến theo người nhân số người hiện tại; thực chi theo người nhân `actualPeople` đã chốt. Bản cũ thiếu trường này được chốt trước khi đổi số người. Đặt chỗ có thực chi ròng = tiền đã trả − tiền đã hoàn; hủy không xóa tiền chưa được hoàn và không còn khoản phải trả. Hoạt động liên kết đặt chỗ tồn tại không cộng chi phí riêng, kể cả khi đặt chỗ hủy. Xóa đặt chỗ sẽ bỏ liên kết; hoàn tác có thể phục hồi thay đổi.

Chia tiền chỉ dùng khoản thực chi đã gán đúng thành viên hiện tại. Đổi thứ tự tên giữ danh tính người trả; tên mới thay tên cũ ở cùng dòng là đổi tên; người bị loại khỏi nhóm giữ tên trên khoản chi và được báo chưa phân bổ. App không chuyển tiền và chưa có sổ ghi nhận khoản hoàn trả giữa thành viên.

`travelMinutes` là thời gian đến hoạt động từ điểm trước, do người dùng ước tính. Lịch gợi ý khởi tạo khoảng di chuyển 25 phút để điều chỉnh, không phải kết quả định tuyến thực tế. Chế độ đang đi dùng giờ đã nhập, không dùng GPS và không tự đánh dấu đã đến.

Giới hạn dữ liệu: 30 chuyến, tối đa 90 ngày trong khoảng chính của mỗi chuyến; 600 hoạt động, 400 khoản chi riêng, 100 đặt chỗ, 300 địa điểm, 300 nguồn tham khảo, 500 mục checklist/chuyến. Dữ liệu compact UTF-8 tối đa 1.800.000 byte, chừa khoảng an toàn cho hàng D1 tối đa 2.000.000 byte theo https://developers.cloudflare.com/d1/platform/limits/. Tệp nhập/request tối đa 4.000.000 byte nhưng nội dung sau kiểm tra vẫn phải trong giới hạn lưu. Các trường mới đều tùy chọn, giữ tương thích sao lưu version 1.

Google Maps mở tối đa 5 điểm mỗi chặng (bao gồm 3 điểm trung gian); riêng công cộng mở từng cặp điểm và nối tiếp đủ điểm của tuyến. URL quá dài được xử lý bằng tìm kiếm riêng có giải thích; không âm thầm bỏ điểm cuối. App chưa tự tối ưu tuyến hoặc tải bản đồ ngoại tuyến.

## Lịch rủ bạn qua link

`lib/share-link.ts` gói lịch vào phần sau dấu `#` của link (`#di=`), nén bằng deflate rồi mã hoá base64url. Trình duyệt không gửi phần này lên máy chủ. Chỉ có ngày, giờ, tên chỗ, địa chỉ, giá dự tính, số người và số tiền mang theo. Ghi chú, vé, số điện thoại, tiền đã tiêu và tên thành viên bị bỏ ra trước khi gói; `scripts/journey-regressions.mjs` kiểm tra điều đó.

## Xếp lịch tự động

`lib/auto-plan.ts` chia đều các chỗ có tên cho từng ngày, không xếp chỗ nào hai lần và không vượt số tiền đã nhập. Bữa nào hết quán có sẵn thì để “Chưa chọn quán” với giá thường gặp ở thành phố đó. Hết chỗ chơi thì báo ra. Cùng một yêu cầu luôn cho cùng một lịch.

Danh sách có 97 chỗ ở 12 thành phố, gộp từ `suggestions-data.json` và `curated-tour-places.json`. Giá và thời lượng là ước chừng do người soạn ghi, không lấy từ Google Maps.

Nguồn soát xét: https://vietnam.travel/vi/place-to-go/ ; https://cafegiang.vn/pages/about-us ; https://mycantho.vn/vi/banhxeo7toi ; https://www.reddit.com/r/Vietnam_Tourism/comments/1rxrqia/trang_an_or_tam_coc/ ; https://www.reddit.com/r/VietNam/comments/1rrnbs2/morning_at_da_nangs_my_khe_beach_quietly_healed/ ; https://www.reddit.com/r/VietNam/comments/1ra974f/what_to_do_in_ho_chi_minh_city/ .

Bài Reddit trong `community-data.json` là ý kiến riêng của người viết, không quy ra sao. Thẻ nào cũng dẫn về bài gốc.

## Hợp đồng liên kết

- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started): `api=1`, mã hóa tham số, tối đa 2.048 ký tự, không cần API key. [Transit không hỗ trợ nhiều đích](https://support.google.com/maps/answer/144339?co=GENIE.Platform%3DDesktop&hl=en-en).
- [Reddit Search](https://support.reddithelp.com/hc/en-us/articles/19696541895316-Available-search-features): dùng truy vấn `q`, không giả định nội dung tìm thấy đã được app đọc.
- [Threads trên web](https://about.fb.com/news/2025/04/new-features-threads-web-experience/): dùng tên miền threads.com. Nút trong app mở Google `site:threads.com`; phạm vi chỉ gồm bài được lập chỉ mục.

Nguồn Reddit tại `lib/community-data.json` là ý kiến cá nhân, không phải thông tin địa điểm xác nhận, không quy đổi thành sao. Ngày đăng khác ngày kiểm tra; không lấy giá/thời tiết/tình trạng sân bay được kể trong bình luận làm dữ liệu hiện tại. Mọi thẻ đều dẫn về bài gốc.

## Bản đồng bộ cũ qua GitHub Gist

Bản GitHub Pages hỗ trợ tự động đồng bộ qua một GitHub Gist không liệt kê. Không yêu cầu Firebase hay máy chủ riêng. Bạn vẫn sử dụng app offline theo trình duyệt bình thường nếu chưa bật đồng bộ.

**Cài đặt:** 1) Vào https://github.com/settings/personal-access-tokens/new và tạo fine-grained token với Account permissions: Gists (Read and write), không cấp quyền repository. 2) Trên web chọn **Mở bản Gist cũ**, sau đó chọn nút ☁️ Đồng bộ thiết bị, nhập token và đặt mật khẩu mã hóa riêng dài tối thiểu 12 ký tự. 3) App tạo hoặc tự tìm Gist mã hóa của bạn. Trên điện thoại/máy tính thứ hai cũng nhập token GitHub và cùng mật khẩu, sau đó chọn bản cloud khi app hỏi. Token và mật khẩu không được gửi vào ChatGPT.

**Bảo mật:** Trước khi lưu, dữ liệu chuyến đi được mã hóa trên thiết bị qua AES-256-GCM, khóa dẫn xuất bằng PBKDF2-SHA256, 310.000 lượt với salt ngẫu nhiên. Token GitHub được mã hóa bằng cùng mật khẩu trước khi lưu tại trình duyệt; mật khẩu mã hóa không được ghi vào storage. Mỗi lần mở trang mới cần nhập mật khẩu để mở khóa. Quên mật khẩu nghĩa là không giải mã được bản cloud; nên tiếp tục tải JSON backup. Gist có chế độ secret/unlisted nhưng **không phải private**: bất cứ ai có URL đều xem được nội dung đã mã hóa. Chỉ nên dùng mật khẩu mạnh, không đưa token vào chat, không gửi URL Gist kèm mật khẩu cho người khác.

**Hoạt động:** Khi mở trang và mở khóa, hệ thống theo dõi bản lưu cục bộ mỗi 5 giây và truy vấn GitHub khoảng 40 giây, đồng thời đồng bộ khi quay lại trang hoặc có mạng. Khi cả thiết bị và cloud cùng thay đổi, app sẽ dừng, bắt buộc tải JSON trước khi thay thế bản thiết bị; tùy chọn chọn bản thiết bị ghi lên cloud có bước xác nhận. GitHub Gist không cung cấp khóa giao dịch so sánh-và-ghi tuyệt đối; không nên sửa cùng một chuyến đi trên hai thiết bị cùng lúc khi chúng còn offline. Không có đồng bộ nền khi đóng trang. Giới hạn dữ liệu bản lưu ~1,8 MB theo định dạng app.

Chế độ Gist dành cho các kết nối cũ. Để chuyển dữ liệu từ Gist, hãy tải lịch xuống thiết bị bằng chế độ Gist cá nhân rồi mở trang chính, đăng nhập Google và chọn **Thêm lịch khách trên máy**.

**Máy dùng chung.** Dùng [liên kết dành cho máy dùng chung](https://thanhlampro1012.github.io/Make-Tour-Plan/?shared=1). Mỗi người nhập token GitHub và mật khẩu mã hóa của mình. Khi mở khóa, ứng dụng tải kho lịch của đúng tài khoản. Tài khoản mới bắt đầu với danh sách trống. Phiên này giữ lịch và thông tin kết nối trong bộ nhớ của tab. Chọn **Đồng bộ ngay** trước khi đăng xuất, nhất là sau khi mất mạng. Đóng tab hoặc tải lại sẽ kết thúc phiên. Tệp JSON do bạn tải xuống vẫn nằm trên thiết bị. Với chế độ cá nhân ở đường dẫn mặc định, trình duyệt vẫn lưu lịch cục bộ và giữ liên kết với chủ tài khoản như trước.

## Phát triển bản Sites

Dùng starter Sites Vinext với React 19, TypeScript, Zod, Drizzle và Cloudflare D1. Các ảnh và phông chữ được phục vụ từ ứng dụng, không cần CDN khi mở trang.

```sh
npm run install:ci
npm test
node node_modules/typescript/bin/tsc --noEmit
npm run build
```

Trong môi trường Sites được quản lý, dùng `sites-preview start <checkout>` theo kỹ năng Sites. Môi trường khác dùng `npm run dev`. Migration tại `drizzle/`; migration đã áp dụng là bất biến. Cấu hình triển khai nằm trong `.openai/hosting.json`. Không đưa khóa bí mật vào trình duyệt hoặc kho nguồn.

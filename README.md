# Lên đường

![Cột cây số đi Đà Lạt cạnh biển chỉ đường](public/og-cover.jpg)

App xếp lịch đi chơi, chạy trên trình duyệt: **[thanhlampro1012.github.io/Make-Tour-Plan](https://thanhlampro1012.github.io/Make-Tour-Plan/)**

Mỗi chuyến là một cột cây số ghi còn mấy ngày nữa đi. Mỗi ngày là một đoạn đường, đi tới đâu đánh dấu tới đó.

## Làm được gì

- Gõ `7h30 bánh căn 55k` là có giờ, tên và giá. Không phải điền mẫu.
- Trễ giờ thì bấm 15, 30 phút hay 1 tiếng, các điểm phía sau tự lùi theo.
- Gõ `cà phê 90k Lan trả` vào sổ chi. Cuối chuyến app tính ai đưa ai bao nhiêu.
- Gửi một link cho bạn bè xem lịch. Ghi chú, mã đặt và tiền đã tiêu không đi theo link.
- Bí ý tưởng thì bốc đại một nơi, app xếp thử vài ngày trong số tiền bạn có.
- Ghi vé, mã đặt phòng, đồ phải mang. Tải bản xem khi mất mạng, tệp lịch cho điện thoại, hoặc in ra giấy.
- Về nhà thì ghi một câu nhớ nhất và tải tấm ảnh kỷ niệm.

## Lịch nằm ở đâu

Không đăng nhập thì lịch nằm trong trình duyệt của bạn. Xoá dữ liệu trình duyệt là mất, nên vào Cài đặt tải một bản về máy. Đăng nhập Google thì lịch lưu theo tài khoản, mở máy khác vẫn thấy.

Giá và giờ mở cửa trong phần gợi ý chỉ là ước chừng. Xem lại trên Maps trước khi đi.

## Chạy trên máy

Cần Node.js 22.13 trở lên.

```sh
npm run install:ci
npm run dev:pages
```

Trước khi đưa lên mạng:

```sh
npm test
node node_modules/typescript/bin/tsc --noEmit
npm run build:pages
```

GitHub Pages lấy thẳng thư mục `docs/` trên nhánh `main`, nên commit cả mã nguồn lẫn `docs/`.

Quy tắc tính tiền, đồng bộ và nguồn dữ liệu nằm ở [lib/README.md](lib/README.md).

## Của người khác

Chữ [Overpass](https://github.com/RedHatOfficial/Overpass) và [Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand), giấy phép SIL OFL 1.1, bản đầy đủ nằm trong `public/fonts/`. Biểu tượng từ [Lucide](https://lucide.dev). Tranh phong cảnh, cột cây số và xe máy vẽ riêng cho app này.

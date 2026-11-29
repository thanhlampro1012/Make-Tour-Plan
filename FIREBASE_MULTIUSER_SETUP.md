# Tài khoản Google trên GitHub Pages

Dự án Firebase `make-tour-plan` phục vụ ứng dụng web Make Tour Plan GitHub Pages trên gói Spark. Trong Firebase Authentication, bật Google và cho phép tên miền `thanhlampro1012.github.io`. Cấu hình Web công khai nằm trong `pages/google-account.tsx`. Quyền quản trị dự án được quản lý qua IAM.

## Sử dụng

1. Trên trang chính, chọn **Đăng nhập Google**. Tài khoản mới có danh sách chuyến đi trống. Để thêm các chuyến đã lưu trong trình duyệt, chọn **Thêm lịch khách trên máy**, kiểm tra danh sách và xác nhận.
2. Khi chỉnh lịch, ứng dụng lưu bản nháp theo UID trên thiết bị và gửi thay đổi lên Firestore. Chờ **Đã lưu theo tài khoản** trước khi chuyển máy.
3. Đăng nhập cùng tài khoản trên thiết bị khác. Nếu hai thiết bị sửa từ cùng một phiên bản, ứng dụng giữ bản nháp, báo xung đột và cho phép xuất nội dung trước khi tải lại.
4. Dùng **Đăng xuất** khi rời máy dùng chung. Chế độ khách có kho lịch riêng của trình duyệt.

## Cơ sở dữ liệu

Triển khai `firestore.rules` cho Cloud Firestore Standard, database `(default)` trong đúng dự án. Mỗi tài khoản truy cập các tài liệu dưới `users/{uid}/planner/`. Tài liệu `current` giữ phiên bản và số phần. Nội dung được chia thành tối đa tám tài liệu để lưu được bản sao 1,8 MB của ứng dụng. Một giao dịch cập nhật phiên bản, nội dung và xóa phần dư cùng lúc. Trình duyệt chỉ sử dụng Firebase SDK cho client.

# StaySync — Web quản lý phòng trọ

Ứng dụng hỗ trợ chủ trọ quản lý dãy trọ, phòng, người thuê, hợp đồng, hóa đơn và sửa chữa; người
thuê có cổng riêng để theo dõi thông tin liên quan.

## Cấu trúc dự án

```text
client/   React + Vite
server/   Express API + MongoDB
```

## Yêu cầu

- Node.js 20.19 trở lên.
- MongoDB Atlas hoặc MongoDB tương thích.

## Cấu hình môi trường

Tại thư mục gốc, tạo file môi trường local từ file mẫu nếu các file này chưa có:

```powershell
if (-not (Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
if (-not (Test-Path client/.env)) { Copy-Item client/.env.example client/.env }
```

Điền `MONGODB_URI`, `MONGODB_DATABASE` và `JWT_SECRET` trong `server/.env`. Để gửi mã xác minh
email, cấu hình thêm `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` và
`EMAIL_OTP_SECRET`. Tải ảnh lên Cloudinary cần `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và
`CLOUDINARY_API_SECRET`.

Frontend mặc định gọi API ở `http://localhost:5000/api`. Nếu backend chạy ở địa chỉ khác, cập nhật
`VITE_API_URL` trong `client/.env` theo mẫu `client/.env.example`.

Không commit `server/.env`, `client/.env` hoặc bất kỳ giá trị kết nối/mật khẩu/khóa bí mật nào. Chỉ
commit các file mẫu `.env.example`.

## Cài đặt và chạy

Mở terminal thứ nhất tại thư mục gốc:

```powershell
cd server
npm ci
npm run dev
```

Mở terminal thứ hai tại thư mục gốc:

```powershell
cd client
npm ci
npm run dev
```

Mở URL Vite hiển thị trong terminal, thường là `http://localhost:5173`. Backend mặc định chạy tại
`http://localhost:5000`; kiểm tra API bằng `http://localhost:5000/api/health`.

## Tài khoản

Ứng dụng không kèm tài khoản mặc định và không tự nạp tài khoản demo. Người dùng tạo tài khoản thật
qua chức năng đăng ký trên website; tài khoản được lưu vào MongoDB mà backend đang cấu hình. Đăng ký
công khai hiện hỗ trợ vai trò chủ trọ (`CHU_TRO`) và người thuê (`KHACH_THUE`). Vai trò quản trị
(`ADMIN`) không thể tự chọn khi đăng ký và cần được cấp riêng nếu dự án cần dùng.

Các thay đổi trong repository không xóa hoặc sửa tài khoản hay dữ liệu đã có trên MongoDB Atlas.

## Các chức năng chính

- Tìm phòng trọ và tìm bạn ở ghép.
- Chủ trọ quản lý dãy trọ, phòng, người thuê, hợp đồng, tin đăng và thu chi.
- Người thuê theo dõi thông tin thuê, hóa đơn, sửa chữa và bảng tin.
- Đăng ký tài khoản bằng xác minh email; các thao tác theo cổng được giới hạn theo vai trò.

Nếu thay `JWT_SECRET`, cần đăng nhập lại để nhận token mới; token cũ sẽ không còn hợp lệ.

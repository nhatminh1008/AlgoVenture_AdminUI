# AlgoVenture Web Portal

Frontend React cho Admin và Instructor, kết nối Spring Boot API. Xem [hướng dẫn chạy ở thư mục gốc](../README.md).

Máy mới cần Node.js 22.12 trở lên và npm. Clone [AlgoVenture_Backend](../../AlgoVenture_Backend/README.md) cùng cấp với repo AdminUI. Trên Windows đã cài JDK 21 và PostgreSQL 18, mở Backend trong IDE rồi Run `AlgoVentureApplication`: lần đầu tự tạo cấu hình/database, sinh mật khẩu Admin/Instructor trong `.runtime/dev-secrets.json` và khởi động API. Xem README Backend để lấy đúng khóa mật khẩu hoặc thiết lập database trên macOS/Linux. Lệnh dưới đây chạy từ thư mục `algoventure-admin`:

```sh
npm ci
npm run dev
```

Mặc định mở Portal tại `http://127.0.0.1:5174` và Vite proxy `/api` tới `127.0.0.1:8081`. Đổi các địa chỉ trong file `AlgoVenture_Backend/.env` của repo Backend cùng cấp với AdminUI. Chạy `npm run dev:vercel` để dùng backend Production từ máy local. Xem [cấu hình triển khai Portal trên Vercel](../README.md#kết-nối-portal-với-backend-vercel).

Luồng Instructor theo UC9: chọn lớp → tạo/giao bộ thử thách → theo dõi tiến độ → xem phân tích hoặc xuất kết quả. Danh sách lớp có lối tắt giao thử thách và xem tiến độ. Khi chuyển giữa các mục trong lớp, lớp đang chọn được giữ trong URL. Có thể xuất CSV trực tiếp từ trang lớp hoặc tiến độ; trang xuất kết quả cung cấp thêm JSON.

Giao diện Instructor không còn tải lên hay đính kèm tài liệu. API tài liệu và các liên kết dữ liệu cũ được giữ để tương thích; thay đổi này không xóa dữ liệu đã lưu. Điểm quiz và tiến độ bài giao lấy từ Backend.

Kiểm tra: `npm test`, `npm run lint`, `npm run build`.

Giao diện dùng màu xanh dương, sidebar theo vai trò, tìm trang bằng `Ctrl+K` và danh sách lớp dạng thẻ hoặc bảng. Các trang dùng chung kiểu nút, biểu mẫu, bảng dữ liệu và trạng thái. Menu chuyển sang dạng thu gọn trên điện thoại.

Logo SVG nằm trong `public/brand`: biểu tượng, bản chữ dùng trên nền sáng và bản chữ dùng trên nền tối. Ảnh `public/images/algoventure-learning-map.png` được sao chép nguyên bản từ `AlgoVenture_Unity/Documentation/Previews/Map_Web.png`; đây là ảnh bản đồ học tập của dự án Unity, không phải ảnh minh họa tạo mới.

Test đối chiếu curriculum ưu tiên repo [AlgoVenture_Backend](../../AlgoVenture_Backend/README.md) bên cạnh AdminUI và hỗ trợ các cấu trúc thư mục cũ. Nếu đặt backend ở vị trí khác, đặt `BACKEND_CURRICULUM_PATH` tới tệp `src/main/resources/curriculum.json` trước khi chạy `npm test`.

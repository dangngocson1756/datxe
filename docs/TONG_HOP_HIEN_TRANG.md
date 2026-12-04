# RideCloud · Hiện trạng bản quản trị

Ngày kiểm tra 04/12/2026. Nhánh `feature/admin` bổ sung quản trị vào phiên bản đã có đăng ký khách/tài xế, cước theo km và lịch sử từng lần thanh toán. Mốc trước tính năng admin là commit `9378c67`. Các thay đổi sau mốc này xem bằng `git log --oneline 9378c67..feature/admin`.

## 1. Những việc đã làm

| Phần | File chính | Thay đổi |
|---|---|---|
| Tài khoản quản trị | `AdminAccount.java`, `UserService.java`, `.env.example`, `compose.yaml`, `compose.cloud.yml` | User Service dùng cấu hình riêng để tạo admin lần đầu, băm mật khẩu và giữ nguyên tài khoản sau restart. Đăng ký công khai vẫn chỉ nhận khách và tài xế. |
| Duyệt tài xế | `Driver.java`, `DriverApprovalSchema.java`, `DriverService.java`, `DriverAdminService.java` | Hồ sơ mới chờ duyệt. Khi bật sẵn sàng và khi giữ xe, Driver kiểm tra trạng thái dưới khóa. Thu hồi khi rảnh đưa xe về OFFLINE. Nếu đang bận, tài xế hoàn tất chuyến rồi về OFFLINE. |
| Nhật ký | `AdminAuditLog.java`, `AdminAuditRepository.java` | Driver thêm một dòng cho mỗi quyết định đổi trạng thái trong cùng giao dịch. Lặp lại giữ nguyên lý do, thời điểm và số dòng. Admin đọc 50 quyết định gần nhất. |
| Theo dõi chuyến và tiền | `RideService.java`, `PaymentService.java` và các controller, repository tương ứng | Hai danh sách chỉ đọc lấy cước, km và lần thanh toán đã lưu. Mỗi lần thử hiện kết quả riêng cùng trạng thái tổng và biên nhận của chuyến. |
| Giao diện | `AdminScreen.tsx`, `DriverVehicleForm.tsx`, `page.tsx`, `lib/api.ts` | Admin dùng form đăng nhập chung, có bốn tab. Tài xế thấy quyết định, lý do và có thể cập nhật hồ sơ trong khi chờ hoặc sau khi bị từ chối. |

Chức năng đặt xe, định vị mô phỏng, biểu giá mở cửa (**15.000 đ cho 2 km đầu + 8.000 đ/km tiếp theo**, cấu hình qua biến môi trường) và thanh toán có biên nhận được hoàn thiện trên nền bản quản trị. Các chuyến cũ trước khi đổi biểu giá giữ nguyên số km và cước đã lưu (22.000 đ, 103.680 đ) nhờ các cột `baseFareVnd`/`baseDistanceKm` cho phép NULL. Ngoài ra bổ sung index phụ cho các bảng `drivers`, `admin_audit_log`, `rides`, `payment_attempts`; bật `server.shutdown=graceful` cho bốn backend; và cho phép `frontend` khởi động không bị khóa cứng bởi healthcheck của từng backend (`service_started`).

<details>
<summary>Các tệp thay đổi theo thành phần</summary>

| Thành phần | Tệp mới | Tệp cập nhật |
|---|---|---|
| Common và User | `AdminAccount.java`, `RegistrationDirectory.java`, `AdminAccountTest.java` | `CommonConfiguration.java`, `Contracts.java`, `UserController.java`, `UserService.java`, `DemoAccounts.java` |
| Driver | `ApprovalStatus.java`, `DriverApprovalSchema.java`, `DriverAdminController.java`, `DriverAdminService.java`, `AdminAuditLog.java`, `AdminAuditRepository.java`, `DriverApprovalTest.java` | `Driver.java`, `DriverRepository.java`, `DriverService.java`, `DemoDrivers.java`, `application.properties` của Driver |
| Ride và Payment | — | `RideController.java`, `RideRepository.java`, `RideService.java`, `PaymentController.java`, `PaymentAttemptRepository.java`, `PaymentService.java` |
| Frontend | `components/AdminScreen.tsx`, `components/DriverVehicleForm.tsx` | `app/page.tsx`, `app/globals.css`, `components/LoginScreen.tsx`, `components/Status.tsx`, `lib/api.ts` |
| Chạy và kiểm thử | `scripts/check_admin_upgrade.py`, `scripts/compose_test_backend.py`, `tests/compose.api.yaml` | `.env.example`, `compose.yaml`, `compose.cloud.yml`, `scripts/run_local.py`, `scripts/check_all.py`, `scripts/check_browser.py`, `tests/ui/check_ui.cjs` |
| Hướng dẫn và bằng chứng | `docs/test-results-mysql.json`, `docs/ui-test-results-mysql.json`, ảnh nhật ký quản trị | `README.md`, `Giai_thich_RideCloud_Nhom8.md`, các tài liệu API, demo, giải thích, kiểm thử, cloud và hiện trạng trong `docs/`, các JSON kết quả và ảnh giao diện |

Dùng `git diff --name-status 9378c67..feature/admin` để lấy đường dẫn đầy đủ.

</details>

## 2. Kiến trúc và quyền

Java 21, Spring Boot, JPA và Maven cho bốn backend. Next.js, TypeScript và Leaflet cho web. Mỗi service sở hữu một database. Docker dùng MySQL 8.4, chạy trực tiếp dùng bốn tệp H2. Frontend chuyển yêu cầu qua proxy cùng miền. Ride gọi Driver để giữ, theo dõi và nhả xe. Payment hỏi Ride về quyền và cước. Driver tra ngày đăng ký và tên đăng nhập từ User qua REST khi admin mở danh sách hồ sơ.

| Vai trò | Phạm vi |
|---|---|
| RIDER | Đặt và theo dõi chuyến của mình, hủy trước khi bắt đầu, trả tiền sau khi hoàn thành. |
| DRIVER | Khai xe và cập nhật vị trí. Hồ sơ APPROVED mới được bật sẵn sàng và nhận chuyến mới. |
| ADMIN | Duyệt, từ chối hoặc thu hồi hồ sơ. Xem chuyến, từng lần thanh toán và nhật ký quản trị. |
| SERVICE | Dùng khóa dịch vụ để gọi các API nội bộ giữa backend. |

## 3. Đối chiếu yêu cầu môn học

| Yêu cầu | Hành vi thực tế và giới hạn |
|---|---|
| Đặt xe | Hai tài khoản thực hiện đặt, nhận, bắt đầu, hoàn thành hoặc hủy. Driver chỉ ghép hồ sơ đủ điều kiện, còn rảnh và trong bán kính 10 km. |
| Định vị tài xế | Driver lưu tọa độ mô phỏng và thời điểm thực. Khách xem được vị trí trong chuyến. GPS trên điện thoại thật và độ chính xác ngoài đường **chưa xác minh**. |
| Tính phí | Ride cộng chiều dài hai đoạn của tuyến mô phỏng, làm tròn đến 0,01 km. Mặc định tính giá mở cửa 15.000 đ cho 2 km đầu (chuyến ≤ 2 km trả tối thiểu 15.000 đ) và 8.000 đ/km cho phần vượt 2 km. PTIT · Man Thiện → Landmark 81 là 12,96 km, cước 102.680 đ. Đường bộ thực tế **chưa xác minh**. |
| Thanh toán | Kết quả FAILED/SUCCESS được mô phỏng. Số tiền, thời điểm, từng lần thử, quyền truy cập và biên nhận được ghi và kiểm tra trong database. Chưa tích hợp ngân hàng hoặc sandbox bên ngoài. |
| Bốn microservices | User quản lý tài khoản, Driver quản lý tài xế và duyệt, Ride quản lý chuyến, Payment quản lý giao dịch. Bản Docker có thêm frontend và một máy chủ MySQL, tổng cộng sáu container. |

## 4. Kiểm thử và dữ liệu

JUnit qua **15/15** (chạy trong container Maven JDK 21). Bộ API qua **62/62** trên Docker/MySQL thử nghiệm (`test-results-mysql.json`). Ba phiên Chrome qua **39/39** trên Next.js production build kết nối 4 container backend + MySQL 8.4 cô lập (`ui-test-results-mysql.json`). *(Bộ test local H2 trực tiếp trên máy chủ Windows đạt 61/61 API và 39/39 UI ở mốc `feature/admin` trước khi đổi biểu giá; chưa chạy lại trực tiếp trên Windows do máy hiện không có JDK trong PATH.)* [Kết quả và lệnh tái lập](KIEM_THU.md)

Trước khi nâng cấp MySQL, đã ghi dấu đối chiếu của 11 tài khoản, 6 hồ sơ tài xế, 8 lượt giữ xe, 8 chuyến, 6 thanh toán và 8 lần thử. Sau nâng cấp, cùng volume `ridecloud_mysql-data` giữ nguyên các trường gốc của từng bản ghi. Cả 6 hồ sơ cũ thành APPROVED. Các hồ sơ này chưa có thời điểm duyệt thủ công. Hồ sơ được tạo qua ứng dụng sau nâng cấp mặc định PENDING.

Sau khi đi hết chuyến thử trên Docker, cả sáu container đã được dừng và mở lại. Bảy bảng, gồm cả ba quyết định trong nhật ký quản trị, có cùng kết quả đối chiếu trước và sau. Khách và admin đăng nhập lại, đọc được hai lần thanh toán và cùng biên nhận. Bốn backend phản hồi qua web và kết nối đúng database riêng. [Kết quả xác minh](build-validation.json)

## 5. Phần còn lại

Tiêu chí nghiệm thu mô phỏng vị trí, tuyến tính cước và thanh toán cần xác nhận từ giảng viên. Triển khai VM, URL cloud và HTTPS công khai **chưa xác minh**. Cấu hình cloud bắt buộc có tài khoản quản trị. Khả năng chịu tải lớn, vận hành nhiều máy và khôi phục khi mất cả máy chủ **chưa xác minh**.

## 6. Chạy lại và demo

1. Trong thư mục có `compose.yaml`, chạy `python scripts/setup_env.py`. Giữ tệp `.env` riêng của máy và volume đang dùng. Thêm `ADMIN_USERNAME`, `ADMIN_PASSWORD` và tùy chọn `ADMIN_NAME` vào `.env` khi cần khởi tạo admin.
2. Chạy `docker compose up -d --build --wait --wait-timeout 600`. Khi đã có image đúng phiên bản có thể dùng `--no-build`. Kiểm tra bằng `docker compose ps`. [Web](http://localhost:3000) · [Sức khỏe bốn dịch vụ](http://localhost:3000/api/system/health)
3. Dùng ba phiên trình duyệt riêng. Tài xế đăng ký, đăng nhập, lưu xe. Admin duyệt, tài xế chọn PTIT và bật sẵn sàng. Khách đăng ký, đăng nhập, đặt đến Landmark 81. Sau khi hoàn thành, thử thanh toán thất bại rồi thành công. Dùng mã chuyến để đối chiếu lịch sử khách và hai danh sách của admin. [Kịch bản demo](DEMO_VA_CAU_HOI.md)
4. Dừng bằng `docker compose stop`. Chế độ local dùng JDK 21, Node.js 22 và Python 3.10+. Chạy `python scripts/run_local.py` sau khi đặt các biến admin trong PowerShell. H2 và MySQL có lịch sử độc lập. [Hướng dẫn cấu hình](../README.md)

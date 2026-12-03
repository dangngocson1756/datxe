# RideCloud — hiện trạng ngày 03/12/2026

**Lúc 15:08 giờ Việt Nam, RideCloud đang chạy bằng Docker Compose trên máy Windows.** Trang chủ trả HTTP `200`, cả 6 container đều `healthy`, cả 4 backend đều phản hồi. Truy vấn trực tiếp MySQL xác nhận chuyến **Chợ Bến Thành → Nhà thờ Đức Bà** đã hoàn thành, cước **22.000 đ**, thanh toán mô phỏng thành công với biên nhận **`DEMO-82CC73AC`**. [Mở web trên máy chạy dự án](http://localhost:3000) · [Kiểm tra bốn backend](http://localhost:3000/api/system/health)

## 1. Những việc đã làm

**Phần có sẵn trước đợt sửa** gồm bốn backend, giao diện khách và tài xế, đăng nhập, đặt và hủy chuyến, cập nhật vị trí, tính cước, thanh toán mô phỏng, lịch sử, Dockerfile, cấu hình Compose và các bộ kiểm thử ban đầu. Người dùng đã demo thành công luồng chạy local trước khi chuyển sang Docker/MySQL.

**Căn cứ phân biệt thay đổi.** `git rev-parse --show-toplevel` xác nhận thư mục hiện tại không thuộc một Git repository. Vì vậy, lịch sử commit, tác giả ban đầu và diff đầy đủ **chưa xác minh**. Bảng dưới dựa trên các thay đổi đã thực hiện trong cuộc trò chuyện, mã hiện tại và kết quả kiểm thử. Lần tổng hợp này chỉ đọc.

| Phần đã sửa hoặc bổ sung | Vấn đề trước đó | Cách xử lý và kết quả |
|---|---|---|
| Thanh toán trên giao diện — `frontend/components/PaymentSummary.tsx`, `frontend/app/page.tsx` | Khi đọc Payment lỗi, web có thể hiện “chờ thanh toán”. Khi đổi chuyến, phản hồi cũ có thể về muộn. | Tách đang tải, tải lỗi, `UNPAID`, `FAILED`, `SUCCESS`. Chỉ `UNPAID` hiện chờ thanh toán. Khi lỗi, web ẩn biên nhận cũ, chặn gửi và cho **Thử lại**. Đã xác minh cả khi dừng container Payment thật. |
| Đăng nhập, lịch sử và cập nhật dữ liệu — `LoginScreen.tsx`, `RideHistory.tsx`, `frontend/lib/api.ts`, `frontend/lib/poll.ts` | Một trang phụ trách nhiều màn hình, quy tắc chọn chuyến xuất hiện hai lần, các lượt tải có thể chồng nhau. | Tách đăng nhập và lịch sử, dùng chung hàm `selectRide`, dọn bộ hẹn giờ và hủy yêu cầu cũ khi đổi phiên. Kiểm thử đã đổi chuyến, đổi tài khoản và đăng xuất khi tài xế đang mô phỏng di chuyển. |
| Chuyển trạng thái chuyến — `backend/ride-service/.../RideService.java` | Một hàm xử lý cả khách hủy và tài xế nhận, bắt đầu, hoàn thành chuyến. | Tách hai nhánh nghiệp vụ. Đã kiểm tra quyền, khóa bản ghi, thứ tự thao tác, gửi lại lệnh và cơ chế nhả tài xế khi Driver phục hồi. |
| Khởi động — `compose.yaml`, `scripts/run_local.py` | MySQL từng báo sẵn sàng khi mới mở Unix socket. Trên Windows, có lần Payment mất khoảng 322 giây để khởi động, khiến Compose dừng chờ trước khi mở frontend. | Kiểm tra MySQL bằng `SELECT 1` qua TCP 3306. Backend có 5 phút khởi động ban đầu, lệnh Compose chờ tối đa 600 giây. Runner local tăng thời gian chờ từ 120 lên 300 giây. Đã dừng và mở lại đủ 6 container với cùng volume. |
| Kiểm thử và hướng dẫn — `scripts/check_all.py`, `tests/ui/check_ui.cjs`, `README.md`, `docs/KIEM_THU.md` | Bộ cũ chưa bao phủ đầy đủ lỗi Payment, phản hồi muộn và chuyển tài khoản. | Bổ sung các trường hợp đó, kiểm tra gửi lệnh trùng và ghi riêng kết quả H2, MySQL, trình duyệt và cloud. |

Có thể đối chiếu trực tiếp ở [giao diện thanh toán](../frontend/components/PaymentSummary.tsx), [xử lý trạng thái chuyến](../backend/ride-service/src/main/java/vn/nhom8/ridecloud/ride/RideService.java#L144) và [nhật ký kiểm thử bản sửa](KIEM_THU.md#L5).

## 2. Công nghệ và kiến trúc hiện tại

- **Backend** dùng Java 21, Spring Boot 3.5.16, Spring Data JPA, Maven và JWT. Mỗi service có ứng dụng, tiến trình và database riêng.
- **Frontend** dùng Next.js 16.4.6, React, TypeScript và Node.js 22 trong Docker. Leaflet hiển thị bản đồ nền OpenStreetMap. Python hỗ trợ chạy dự án và kiểm thử. JUnit kiểm tra Java, Playwright kiểm tra trình duyệt.
- **Môi trường đang phục vụ** là Docker Desktop trên Windows, gồm frontend, bốn backend và một MySQL 8.4.13. Chế độ chạy trực tiếp dùng bốn tệp H2. Cấu hình VM Google Cloud/Azure và HTTPS bằng Caddy đã có, còn triển khai cloud thực tế **chưa xác minh**. [Cấu hình Compose](../compose.yaml) · [Cấu hình triển khai cloud](TRIEN_KHAI_CLOUD.md)

| Service | Trách nhiệm | Database MySQL |
|---|---|---|
| User | Đăng ký, đăng nhập, cấp JWT, đọc hồ sơ | `ridecloud_user` |
| Ride | Báo giá, tạo chuyến, điều phối tài xế, kiểm tra chuyển trạng thái, lưu lịch sử | `ridecloud_ride` |
| Driver | Quản lý hồ sơ xe, tọa độ, trạng thái sẵn sàng và giữ/nhả tài xế | `ridecloud_driver` |
| Payment | Kiểm tra chủ chuyến và cước, ghi kết quả thanh toán mô phỏng, cấp biên nhận và chống ghi trùng | `ridecloud_payment` |

Trình duyệt gọi `/api` qua Next.js. Ride gọi Driver bằng HTTP để giữ xe, đọc vị trí hoặc nhả xe. Payment gọi Ride để lấy trạng thái chuyến và số tiền do máy chủ tính. Các service dùng chung một máy chủ MySQL, mỗi service có tài khoản riêng. Lần kiểm tra hiện trạng ghi nhận **5 kết nối của từng tài khoản vào đúng database tương ứng**. Máy Windows chỉ mở cổng web `127.0.0.1:3000`. [Danh sách API](API.md)

## 3. Mức đáp ứng yêu cầu thầy

| Yêu cầu | Đã triển khai | Bằng chứng kiểm tra | Giới hạn hoặc phần còn thiếu |
|---|---|---|---|
| Đặt xe | Khách đặt và hủy trước khi bắt đầu. Tài xế được phân công có thể nhận, bắt đầu và hoàn thành. | Hai cửa sổ khách/tài xế đi hết luồng trên H2. Hai khách tranh cùng một tài xế chỉ một khách giữ được xe. Trên MySQL, gửi lại cùng khóa đặt trả đúng mã chuyến. | Đã kiểm tra ở quy mô demo. Tải lớn **chưa xác minh**. |
| Định vị tài xế | Nút GPS xin quyền và gửi tọa độ trình duyệt tới Driver. Khách xem vị trí trên bản đồ. Nút chạy giả lập tạo tọa độ để demo. | Chrome được cấp tọa độ kiểm thử, Driver ghi nguồn `GPS`, khách đọc lại đúng tọa độ. Chế độ giả lập cũng cập nhật qua API. | GPS trên điện thoại thật và độ chính xác ngoài đường **chưa xác minh**. Đường A–B trên bản đồ là minh họa. |
| Tính phí chuyến đi | Ride tính cước phía máy chủ. Quãng đường lấy khoảng cách đường chim bay × 1,25. Giá gồm 12.000 đ mở cửa, 8.000 đ/km và 500 đ/phút ước tính, làm tròn đến 1.000 đ. | 4 kiểm thử JUnit qua. Chuyến đối chiếu có cước và số tiền ghi ở Payment cùng bằng **22.000 đ**. | Quãng đường và thời gian là **ước tính**. Chưa tích hợp định tuyến đường bộ. |
| Thanh toán | Chủ chuyến đã hoàn thành được thử thanh toán thất bại hoặc thành công. Kết quả và biên nhận được ghi vào database thật. | MySQL ghi **2 lần thử** cho chuyến `DEMO-82CC73AC`. Sau lần thất bại, bốn yêu cầu thành công đồng thời trả cùng một giao dịch. Biên nhận còn sau restart. | **Mô phỏng thanh toán**. Chưa có sandbox của nhà cung cấp, giao dịch ngân hàng hay chuyển tiền thật. |
| Bốn microservices | User, Ride, Payment và Driver chạy độc lập, giao tiếp qua HTTP và sở hữu dữ liệu riêng. | Bốn API sức khỏe đều báo hoạt động. Khi dừng riêng Payment, API Payment trả `503`, API Ride vẫn trả `200`. | Bản đang chạy dùng một máy và một máy chủ MySQL. Khả năng chịu lỗi khi mất cả máy **chưa xác minh**. |

## 4. Kiểm thử đã thực hiện

| Môi trường | Lệnh hoặc cách kiểm tra | Kết quả bản ngày 03/12 |
|---|---|---|
| Java, không cần database | Maven `package` chạy bộ `FareCalculatorTest` | **4 qua, 0 thất bại, 0 lỗi** |
| Local, bốn JVM và bốn H2 tạm | `python scripts/check_all.py` | **40 qua, 0 thất bại**. Bao gồm phân quyền, đầu vào, giá cước, gửi trùng, tranh chấp tài xế, Driver ngắt rồi phục hồi và dữ liệu sau restart. |
| Chrome, Next.js production và H2 tạm | `npm run build`, sau đó `python scripts/check_browser.py` | **24 qua, 0 thất bại**. Hai phiên đi từ đặt xe đến lịch sử, thử thất bại rồi thành công, hủy chuyến, đổi tài khoản và xử lý Payment mất kết nối. Đã kiểm tra khung nhìn 1440 × 1000 và 390 × 844. |
| Docker trên Windows, MySQL thật | Gọi API qua web, đối chiếu SQL, dừng/mở lại cả hệ thống, sau đó dừng riêng Payment khi Chrome đang hiển thị biên nhận | Cả 6 container trở lại `healthy`. Lịch sử giữ cả `DEMO-82CC73AC` và `DEMO-DF22CF35`. Khi Payment ngừng, web ẩn biên nhận và chặn trả tiền. Khi phục hồi, cùng cửa sổ hiện lại đúng biên nhận. Đây là kiểm tra theo kịch bản, chưa có tổng số ca MySQL chuẩn hóa. |

**Độ phù hợp của bằng chứng.** JAR của Ride được build lại sau thay đổi Java. Bản frontend production được build lúc 11:45 ngày 03/12, sau lần sửa mã giao diện cuối. Kết quả 24 kiểm tra UI được ghi lúc 11:51. Cấu hình Compose chỉnh lúc 14:54 đã được kiểm tra riêng bằng lần khởi động lại sau đó. Các số **35 API và 17 UI ngày 02/12** chỉ là mốc cũ. Lần tổng hợp này đọc lại kết quả, kiểm tra web và truy vấn MySQL ở chế độ chỉ đọc. [Kết quả build và JUnit](build-validation.json) · [40 kiểm tra API](test-results.json) · [24 kiểm tra UI](ui-test-results.json)

## 5. Những việc còn lại

1. **Cần xác nhận trước khi nộp.** Hỏi thầy ba điểm có thể ảnh hưởng việc nghiệm thu: có chấp nhận cước ước tính, thanh toán mô phỏng và demo Docker trên máy cá nhân hay phải có URL cloud. Trong luồng demo đã kiểm tra, chưa ghi nhận lỗi đang chặn từ đặt xe đến xem lịch sử.
2. **Cần làm nếu yêu cầu GPS thực tế.** Thử trên điện thoại, cấp quyền vị trí, đối chiếu tọa độ hiển thị ở cửa sổ khách. Bằng chứng hiện có xác nhận đường truyền dữ liệu và hành vi giao diện với tọa độ thử.
3. **Cần tài khoản hoặc phê duyệt nếu mở rộng phạm vi.** Sandbox thanh toán cần nhà cung cấp và thông tin truy cập thử. Cloud cần tài khoản dự án, quyền tạo VM và quyết định chi phí. Nếu cần tên miền HTTPS công khai, bổ sung tên miền và DNS. Hiện cấu hình cloud đã qua `docker compose ... config --quiet`, còn VM, chứng chỉ và URL thực tế **chưa xác minh**.
4. **Tùy chọn.** Kiểm thử tải hoặc nhiều máy chủ khi có tiêu chí tương ứng. Đổi ngôn ngữ, framework hay thêm dịch vụ hạ tầng không phải điều kiện để tái hiện luồng demo hiện tại.

## 6. Cách chạy bản hiện tại

**Docker trên Windows.** Cần Docker Desktop đang chạy ở chế độ Linux containers, Docker Compose và Python. Mở PowerShell trong thư mục `RideCloud_Nhom8`. Với máy mới hoặc sau khi sửa mã, chạy:

```powershell
python scripts/setup_env.py
docker compose config --quiet
docker compose --parallel 1 build
docker compose up -d --no-build --wait --wait-timeout 600
docker compose ps
```

Trên máy đã có image hiện tại, chỉ cần hai lệnh cuối. Dừng bằng `docker compose stop --timeout 60`. Dữ liệu MySQL nằm trong volume `ridecloud_mysql-data`. Giữ volume và tệp `.env` hiện có khi khởi động lại. Tùy chọn `down -v` sẽ xóa volume.

**Chạy trực tiếp bằng H2.** Cần JDK 21, Node.js 22 và Python 3.10 trở lên. Giải phóng cổng 3000 nếu Docker đang phục vụ, rồi chạy `python scripts/run_local.py`. Dừng bằng `Ctrl+C`. Trên máy đã kiểm tra, PowerShell mặc định nhận Node 24 và chưa tìm thấy `java` trong `PATH`. Bộ JDK 21 và Node 22 đã dùng để kiểm thử nằm ở `..\.ridecloud-tools`. H2 lưu trong bốn tệp `data/*.mv.db`. Lịch sử của H2 và Docker/MySQL được lưu riêng.

**Mở demo.** Truy cập [http://localhost:3000](http://localhost:3000) trên máy chạy dự án. Cửa sổ A dùng **Khách demo** (`khach`). Cửa sổ B dùng tài khoản được phân công trong số `taixe1`, `taixe2`, `taixe3`. Thông tin đăng nhập mẫu công khai ở mục 2 của README. Khi gửi dự án để kiểm tra, gửi mã nguồn và `.env.example`, giữ riêng `.env` và khóa phiên trong `data/`. [Hướng dẫn chạy và tài khoản mẫu](../README.md)

**Kết luận.** RideCloud đã demo trọn vẹn đặt xe, theo dõi tài xế, tính cước, thanh toán mô phỏng và xem lịch sử với đúng bốn microservices. Bản Docker/MySQL đã chứng minh dữ liệu còn sau khởi động lại và giao diện xử lý được khi Payment ngừng hoạt động. Phần cần chốt với thầy là mức độ thực tế của định vị, định tuyến, thanh toán và yêu cầu triển khai cloud.

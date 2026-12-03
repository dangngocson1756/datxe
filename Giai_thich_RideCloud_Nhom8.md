# Hiểu RideCloud để tự trình bày với thầy

## 1. Em đang làm gì?

“Nhóm em xây dựng website gọi xe theo kiến trúc microservices. Khách chọn điểm đón, điểm đến và xem giá trước khi đặt. Hệ thống phân tài xế sẵn sàng gần điểm đón. Tài xế nhận, bắt đầu và kết thúc chuyến. Khách theo dõi vị trí và thanh toán mô phỏng sau khi hoàn thành. Bốn backend có dữ liệu riêng và giao tiếp qua REST.”

Đây là mô tả đúng với code. Phần thanh toán thử và đường di chuyển mẫu phải được nói rõ khi báo cáo. Một bản demo bám nội dung đề chưa đồng nghĩa thầy đã duyệt mọi giới hạn mô phỏng.

## 2. Những khái niệm cần nắm

| Khái niệm | Hiểu theo ứng dụng này |
|---|---|
| Frontend | Trang web người dùng nhìn thấy và bấm nút, viết bằng Next.js/React |
| Backend | Xử lý yêu cầu, kiểm tra quyền, tính giá, lưu dữ liệu bằng Java/Spring Boot |
| API | Địa chỉ và định dạng để chương trình gửi yêu cầu; ví dụ POST `/api/rides` để đặt xe |
| HTTP/REST | Giao tiếp request–response qua mạng, dữ liệu JSON |
| Controller | Nhận request, đọc dữ liệu đầu vào và chuyển cho lớp xử lý |
| Service trong Java | Lớp nghiệp vụ nằm trong một ứng dụng backend |
| Microservice | Một ứng dụng backend có thể chạy/triển khai riêng; khác với chỉ một lớp tên Service |
| Repository/JPA | Lớp đọc ghi dữ liệu, ánh xạ entity Java sang bảng database |
| JWT | Chuỗi chứng thực sau đăng nhập, có chữ ký và thời hạn; gửi trong Authorization |
| Docker image | Gói ứng dụng và môi trường chạy |
| Container | Tiến trình được tạo từ image, có mạng và tài nguyên cấu hình riêng |
| Docker Compose | Khai báo cách chạy nhiều container cùng nhau trên một host |
| Cloud VM | Máy ảo thuê trên Google Cloud/Azure; nhóm cài Docker và ứng dụng lên đó |

Một lớp `RideService.java` không tự làm cả hệ thống thành microservices. Trong bài này bốn `...Application.java` tạo bốn Spring Boot app, chạy bốn JAR, bốn cổng và dùng dữ liệu riêng.

## 3. Mỗi microservice làm phần nào?

| Dịch vụ | Dữ liệu sở hữu | Nghiệp vụ chính | File nên mở |
|---|---|---|---|
| User | `accounts` | Đăng ký, mã hóa mật khẩu, đăng nhập, cấp JWT | `UserService.java`, `CommonConfiguration.java` |
| Driver | `drivers`, `reservations` | Vị trí, trạng thái tài xế, chọn/giữ/nhả xe | `DriverService.java` |
| Ride | `rides` | Tính giá, đặt chuyến, chuyển trạng thái, bù trừ | `RideService.java`, `FareCalculator.java` |
| Payment | `payments` | Kiểm tra chủ chuyến, lấy số tiền, lưu kết quả thử | `PaymentService.java` |

`backend/common` là **thư viện được đóng vào các JAR**, không phải microservice thứ năm. Nó dùng chung mã xác thực, DTO và HTTP client; không tạo một database dùng chung.

Dữ liệu `riderId`/`driverId` trong Ride là ID tham chiếu qua dịch vụ. Không có SQL JOIN và khóa ngoại nối xuyên các database. Ride lưu bản sao tên khách/tài xế/xe ở thời điểm đặt để hiển thị lịch sử. Chưa có cơ chế đồng bộ tên khi hồ sơ ở dịch vụ khác thay đổi.

## 4. Kiến trúc giao tiếp

```mermaid
flowchart TD
  B[Trình duyệt] --> G[Next.js và proxy API]
  G --> U[User Service]
  G --> R[Ride Service]
  G --> D[Driver Service]
  G --> P[Payment Service]
  R -->|Giữ xe và theo dõi| D
  P -->|Kiểm tra chuyến và giá| R
  U --> UD[(User DB)]
  D --> DD[(Driver DB)]
  R --> RD[(Ride DB)]
  P --> PD[(Payment DB)]
```

Frontend đóng vai trò một cổng proxy nhẹ qua các route `/api/...`. Đây **không phải Spring Cloud Gateway**, chưa có discovery server hoặc cân bằng tải nhiều replica. `USER_URL`, `DRIVER_URL`, `RIDE_URL`, `PAYMENT_URL` cấu hình địa chỉ service. Trong Compose các tên service được phân giải trong mạng Docker.

Local dùng bốn file H2. Docker dùng bốn database logic, mỗi database có user riêng, trên **một** máy chủ MySQL. Như vậy tách quyền sở hữu dữ liệu nhưng vẫn dùng chung hạ tầng DB; MySQL là một điểm lỗi chung. Không nói rằng bài này có bốn máy chủ database độc lập.

## 5. Theo dõi một lần bấm Đặt chuyến

1. Trình duyệt đã có JWT từ User Service. Khách chọn A và B; frontend gửi POST `/api/rides/quote`.
2. Next.js proxy chuyển request đến Ride Service. Spring Security xác minh JWT. Controller kiểm tra trường đầu vào.
3. `FareCalculator.quote()` kiểm tra tọa độ, tính quãng đường và thời gian ước tính, trả bảng giá.
4. Khi bấm đặt, frontend tạo `Idempotency-Key`, gửi POST `/api/rides` với tên và tọa độ hai điểm. Frontend **không gửi giá làm nguồn quyết định**.
5. `RideService.book()` tính lại giá, lưu chuyến trạng thái `REQUESTED`, giữ `activeRider` để một khách không có hai chuyến đang chạy.
6. Ride gọi API nội bộ `POST /internal/drivers/reserve`, kèm ID chuyến, tọa độ điểm đón và khóa nội bộ.
7. Driver tìm tài xế sẵn sàng trong 10 km, sắp theo khoảng cách. Trong transaction, khóa bản ghi, kiểm tra lại trạng thái rồi đặt tài xế `BUSY` và lưu `currentRideId`.
8. Ride nhận thông tin xe, lưu vào chuyến và đổi trạng thái `ASSIGNED`. Response trở về khách.
9. Giao diện tài xế kiểm tra chuyến theo chu kỳ 3 giây nên thấy yêu cầu và có thể nhận chuyến.

```mermaid
sequenceDiagram
  participant Web as Web khách
  participant Ride as Ride Service
  participant Driver as Driver Service
  Web->>Ride: Đặt xe với JWT và khóa yêu cầu
  Ride->>Ride: Lưu REQUESTED và giá
  Ride->>Driver: Giữ tài xế gần điểm đón
  Driver->>Driver: Khóa dữ liệu và đánh dấu BUSY
  Driver-->>Ride: Thông tin tài xế
  Ride->>Ride: Lưu ASSIGNED
  Ride-->>Web: Chuyến đã được phân xe
```

Nếu không có xe, Driver trả lỗi 409; Ride đánh dấu `FAILED`, giải phóng `activeRider` và thực hiện thao tác nhả xe để xử lý cả trường hợp request giữ xe bị đến muộn.

## 6. Trạng thái chuyến

```mermaid
stateDiagram-v2
  [*] --> REQUESTED
  REQUESTED --> ASSIGNED: Giữ được tài xế
  REQUESTED --> FAILED: Hết hạn hoặc lỗi ghép xe
  ASSIGNED --> ACCEPTED: Tài xế nhận
  ACCEPTED --> IN_PROGRESS: Tài xế bắt đầu
  IN_PROGRESS --> COMPLETED: Tài xế hoàn thành
  REQUESTED --> CANCELLED: Khách hủy
  ASSIGNED --> CANCELLED: Khách hủy
  ACCEPTED --> CANCELLED: Khách hủy
```

Khách chỉ hủy trước khi `IN_PROGRESS`. Chỉ tài xế được gán cho chuyến mới nhận/bắt đầu/hoàn thành. Không thể gọi “hoàn thành” ngay từ `ASSIGNED`. Trạng thái thanh toán lưu tại Payment Service, tách với trạng thái chuyến.

## 7. Tính phí: giải thích được bằng một ví dụ

File `backend/common/.../Geo.java` tính khoảng cách Haversine giữa hai cặp vĩ độ/kinh độ. Nó tính đường ngắn trên bề mặt Trái Đất theo mô hình cầu, **không tìm tuyến đường giao thông**.

Trong `FareCalculator.java`:

- Khoảng cách tính cước = Haversine × **1,25**, làm tròn 2 chữ số thập phân. Hệ số 1,25 là giả định của demo, không phải dữ liệu đo thực tế.
- Thời gian ước tính = làm tròn lên `(km / 25) × 60` phút; giả định tốc độ 25 km/h.
- Phí = 12.000 đ mở cửa + 8.000 đ/km + 500 đ/phút.
- Tổng làm tròn đến 1.000 đ gần nhất. Cước chốt tại lúc đặt, không tính lại theo số giây thao tác demo.

Ví dụ **giả sử quãng đường tính cước là 2 km**: thời gian = 5 phút; phí trước làm tròn = 12.000 + 16.000 + 2.500 = 30.500 đ; tổng = **31.000 đ**. Đây là ví dụ công thức, không khẳng định một tuyến thực tế dài 2 km.

Tọa độ phải hợp lệ. Khoảng cách Haversine dưới 50 m hoặc trên 200 km bị từ chối để giữ phạm vi demo.

## 8. Định vị tài xế là thật hay giả?

Có hai nguồn và đều lưu trường `locationSource`:

- **GPS:** người dùng bấm cập nhật GPS, trình duyệt xin quyền rồi trả tọa độ; ứng dụng gửi tọa độ này tới Driver Service. Trình duyệt có thể suy vị trí từ nhiều nguồn, không nhất thiết cảm biến GPS vật lý. Đây là cập nhật **một lần mỗi lần bấm**, chưa theo dõi nền liên tục.
- **DEMO:** tài xế mẫu khởi tạo quanh Bến Thành. Nút chạy lộ trình giả lập nội suy 20 bước, mỗi khoảng 700 ms gửi một tọa độ đến server. Vị trí giả lập được ghi rõ trong giao diện.

Khách gọi tracking qua Ride Service khoảng 3 giây/lần; Ride đọc vị trí hiện tại từ Driver Service. Cách này gọi là **polling**, không phải WebSocket đẩy tức thời. Driver còn sẵn sàng chỉ được tìm nếu GPS mới trong 10 phút; vị trí DEMO được giữ để tiện trình diễn.

Không có reverse geocoding/tìm kiếm địa chỉ tự do. Có các điểm mẫu và chọn trực tiếp trên bản đồ. OpenStreetMap cung cấp nền bản đồ, Leaflet vẽ các marker. Đường đứt A–B không phải tuyến đường do API chỉ đường trả về.

## 9. Thanh toán và chống trùng

Khách chỉ được thanh toán chuyến của mình đã `COMPLETED`. Payment Service hỏi Ride Service qua API nội bộ để kiểm tra điều kiện và lấy số tiền đã chốt. Kết quả thử có `SUCCESS` hoặc `FAILED`.

Một `rideId` chỉ có một bản ghi payment. Khi thanh toán, service khóa bản ghi trong transaction. Nếu đã thành công thì trả lại giao dịch cũ, không tạo thêm một lần thành công. `Idempotency-Key` giúp gửi lại đúng một yêu cầu mà không tăng lần thử. Sau một lần thất bại, yêu cầu mới có khóa mới được phép thử lại. Receipt bắt đầu bằng `DEMO-`.

**Không có kết nối ngân hàng, webhook nhà cung cấp, hoàn tiền thật hoặc xử lý thẻ.** Khi `DEMO_MODE=false`, API tạo thanh toán trả 503 vì chưa cấu hình nhà cung cấp thật. Tắt cờ này không biến ứng dụng thành sản phẩm thanh toán thật.

## 10. Xử lý lỗi giữa các microservice

Database transaction chỉ đảm bảo trong **một service**. Không thể giả định thao tác lưu Ride và đổi Driver là cùng một transaction.

Khi khách hủy hoặc tài xế hoàn thành, Ride cập nhật trạng thái chuyến và đặt `releasePending=true` trước. Sau đó gọi Driver để nhả xe. Nếu Driver đang ngừng, chuyến vẫn kết thúc; cờ còn lại trong DB. Tác vụ `reconcile()` chạy sau mỗi khoảng 10 giây để thử lại. Khi Driver phục hồi và nhả xe thành công, Ride xóa cờ.

Đây là **bù trừ và đồng bộ lại đơn giản**, chưa phải nền tảng Saga đầy đủ. Chưa có broker, outbox hay cơ chế xử lý mọi chuỗi sự cố trong hệ thống thực tế. Giao diện có thông báo khi đang chờ đồng bộ tài xế.

`Reservation` ở Driver giữ dấu chuyến đã được nhả. Nếu một yêu cầu giữ xe đến muộn sau khi đã hủy, Driver từ chối, tránh hồi sinh chuyến cũ. Chuyến kẹt `REQUESTED` trên 60 giây được tác vụ định kỳ đánh dấu thất bại và nhả xe.

## 11. Xác thực và quyền

- Mật khẩu được băm BCrypt, không lưu plaintext.
- User cấp JWT HMAC-SHA256, thời hạn 2 giờ. Bốn service kiểm tra chữ ký, issuer và thời hạn.
- Vai trò `RIDER`/`DRIVER`; không có quyền ADMIN cho người tự đăng ký.
- JWT gửi trong `Authorization: Bearer ...`; mỗi API quan trọng còn kiểm tra ID chủ chuyến/tài xế.
- API nội bộ cần `X-Internal-Key`. Next.js không chuyển đường `/internal/...` từ người dùng.
- Logout chỉ xóa phiên phía trình duyệt; token đã bị sao chép vẫn còn giá trị đến hết hạn. Chưa có blacklist hay refresh token.
- Cả bốn service dùng chung khóa HMAC trong bản học tập, nên ranh giới tin cậy còn rộng. Bản nâng cấp có thể dùng chữ ký bất đối xứng và quản lý khóa tốt hơn.

Đừng nói “đã bảo mật tuyệt đối”. Đây là cơ chế xác thực và phân quyền cơ bản đã được kiểm thử; chưa có kiểm thử xâm nhập, rate limiting, quy trình xác minh tài xế thật hoặc giám sát production.

## 12. Phần điện toán đám mây ở đâu?

Có ba mức cần phân biệt khi báo cáo:

| Mức | Bằng chứng |
|---|---|
| Microservices chạy local | Bốn JAR/process, cổng và database riêng; API giữa các service |
| Container hóa | Dockerfile, Compose, image, container, network, volume, healthcheck |
| Triển khai cloud | VM thuộc tài khoản nhóm, container thực chạy trên VM, URL/SSH tunnel sử dụng được, log và ảnh chụp thật |

Bản mã nguồn có đủ cấu hình để triển khai một VM trên Google Cloud/Azure. **Chưa có bằng chứng triển khai cloud thật trong gói này.** Nhóm cần làm bước cloud rồi bổ sung minh chứng trước khi mô tả là đã triển khai.

Trên một VM, dịch vụ có thể restart/build riêng nhưng vẫn cùng phụ thuộc host. Không có HA nhiều máy, tự mở rộng, cân bằng tải nhiều instance hay Kubernetes. Một VM tắt có thể làm cả hệ thống ngừng.

## 13. Thứ tự đọc code trong một buổi

1. Mở `frontend/lib/api.ts`: xem kiểu dữ liệu, cách gửi API, tên trạng thái.
2. Mở `RideController.java`: tìm đường `/quote`, POST đặt xe, các action.
3. Mở `FareCalculator.java`: tự tính một giá mẫu.
4. Mở `RideService.book()`, đối chiếu từng bước với mục 5.
5. Mở `DriverService.reserve()` và `release()`: giải thích giữ xe/nhả xe và khóa bản ghi.
6. Mở `PaymentService.pay()`: chỉ ra nơi lấy số tiền và chống thanh toán lặp.
7. Mở `compose.yaml`: chỉ được từng service, URL nội bộ, database và volume.
8. Tự đặt một chuyến, xem Network trong DevTools và đối chiếu request/response.

Khi có chỗ chưa hiểu, dùng ID chuyến thật từ demo để lần theo log và dữ liệu. Mục tiêu là giải thích được “nhận gì → kiểm tra gì → gọi đâu → lưu gì → trả gì”, không phải học thuộc mọi annotation.

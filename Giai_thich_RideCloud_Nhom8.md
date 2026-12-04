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
| Driver | `drivers`, `reservations`, `admin_audit_log` | Hồ sơ xe, duyệt và thu hồi, vị trí, giữ/nhả tài xế | `DriverService.java`, `DriverAdminService.java` |
| Ride | `rides` | Tính giá, đặt chuyến, chuyển trạng thái, bù trừ | `RideService.java`, `FareCalculator.java` |
| Payment | `payments`, `payment_attempts` | Lưu tiền theo chuyến, biên nhận và từng lần thử | `PaymentService.java` |

`backend/common` là **thư viện được đóng vào các JAR**, không phải microservice thứ năm. Nó dùng chung mã xác thực, DTO và HTTP client; không tạo một database dùng chung.

Dữ liệu `riderId`/`driverId` trong Ride là ID tham chiếu qua dịch vụ. Không có SQL JOIN và khóa ngoại nối xuyên các database. Ride lưu bản sao tên khách/tài xế/xe ở thời điểm đặt để hiển thị lịch sử. Chưa có cơ chế đồng bộ tên khi hồ sơ ở dịch vụ khác thay đổi.

## 4. Kiến trúc giao tiếp

```mermaid
flowchart TD
  B["Trình duyệt (poll 3s–15s)"] --> C["Caddy HTTPS :80/:443 (compose.cloud.yml)"]
  C -.-> G["Next.js BFF / Proxy (/api/*)"]
  B -- "Local/HTTP :3000" --> G
  G --> U["User Service :8081"]
  G --> R["Ride Service :8083"]
  G --> D["Driver Service :8082"]
  G --> P["Payment Service :8084"]
  R -->|"Giữ, nhả xe & theo dõi (/internal)"| D
  P -->|"Kiểm tra chuyến & lấy cước (/internal)"| R
  D -->|"Tra ngày đăng ký khi duyệt (/internal)"| U
  subgraph DB["Docker: 1 MySQL 8.4 (4 schema & 4 user riêng) · Local: 4 file H2"]
    UD[("ridecloud_user")]
    DD[("ridecloud_driver")]
    RD[("ridecloud_ride")]
    PD[("ridecloud_payment")]
  end
  U --> UD
  D --> DD
  R --> RD
  P --> PD
```

Frontend đóng vai trò một cổng proxy nhẹ qua các route `/api/...`. Đây **không phải Spring Cloud Gateway**, chưa có discovery server hoặc cân bằng tải nhiều replica. `USER_URL`, `DRIVER_URL`, `RIDE_URL`, `PAYMENT_URL` cấu hình địa chỉ service. Trong Compose các tên service được phân giải trong mạng Docker.

Local dùng bốn file H2. Docker dùng bốn database logic, mỗi database có user riêng, trên **một** máy chủ MySQL. Như vậy tách quyền sở hữu dữ liệu nhưng vẫn dùng chung hạ tầng DB; MySQL là một điểm lỗi chung. Không nói rằng bài này có bốn máy chủ database độc lập.

## 5. Theo dõi một lần bấm Đặt chuyến

1. Khách đăng ký rồi đăng nhập để nhận JWT từ User Service. Khách chọn A và B, frontend gửi POST `/api/rides/quote`.
2. Next.js proxy chuyển request đến Ride Service. Spring Security xác minh JWT. Controller kiểm tra trường đầu vào.
3. `FareCalculator.quote()` kiểm tra tọa độ, tính quãng đường và thời gian ước tính, trả bảng giá.
4. Khi bấm đặt, frontend tạo `Idempotency-Key`, gửi POST `/api/rides` với tên và tọa độ hai điểm. Frontend **không gửi giá làm nguồn quyết định**.
5. `RideService.book()` tính lại giá, lưu chuyến trạng thái `REQUESTED`, giữ `activeRider` để một khách không có hai chuyến đang chạy.
6. Ride gọi API nội bộ `POST /internal/drivers/reserve`, kèm ID chuyến, tọa độ điểm đón và khóa nội bộ.
7. Driver tìm tài xế đã duyệt, đang sẵn sàng trong 10 km. Sau khi khóa bản ghi, Driver kiểm tra lại quyền nhận chuyến, vị trí và tình trạng rảnh rồi mới ghi `BUSY` và `currentRideId`.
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

Luồng thanh toán sau khi hoàn thành chuyến:

```mermaid
sequenceDiagram
  participant Web as Web khách
  participant Pay as Payment Service
  participant Ride as Ride Service
  Web->>Pay: POST /api/payments (JWT + Idempotency-Key)
  Pay->>Ride: GET /internal/rides/{id} (X-Internal-Key)
  Ride-->>Pay: Chủ chuyến, COMPLETED, fareVnd
  Pay->>Pay: Khóa bản ghi, kiểm tra khóa trùng, ghi payments & payment_attempts
  Pay-->>Web: Kết quả lần thử và mã biên nhận (nếu SUCCESS)
```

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

- Ride tạo điểm rẽ cho lộ trình mô phỏng, cộng độ dài Haversine của hai đoạn rồi làm tròn đến 0,01 km. Bản đồ và xe mô phỏng dùng cùng điểm rẽ.
- Biểu giá mở cửa kiểu gọi xe công nghệ (cấu hình qua `FARE_BASE_VND`, `FARE_BASE_KM`, `FARE_RATE_PER_KM`):
  - **2 km đầu** (giá mở cửa / cước tối thiểu): **15.000 đ** (chuyến dài ≤ 2 km vẫn tính 15.000 đ).
  - **Phần quãng đường vượt 2 km**: cộng thêm **8.000 đ/km**.
  - Ride lưu `distanceKm`, `baseFareVnd`, `baseDistanceKm`, `ratePerKm` và tổng `fareVnd` ngay lúc đặt.
- Thời gian ước tính theo vận tốc 25 km/h, chỉ hiển thị để tham khảo.

Ví dụ:
- Chuyến ngắn 0,92 km (Chợ Bến Thành → Nhà thờ Đức Bà): cước **15.000 đ**.
- Chuyến 2,20 km: `15.000 + (2,20 − 2,00) × 8.000` = **16.600 đ**.
- Tuyến PTIT · Man Thiện → Landmark 81 dài 12,96 km: `15.000 + 10,96 × 8.000` = **102.680 đ**.

Tọa độ phải hợp lệ. Khoảng cách Haversine dưới 50 m hoặc trên 200 km bị từ chối để giữ phạm vi demo.

## 8. Định vị tài xế là thật hay giả?

Ở bản local, tài xế chọn địa điểm có sẵn trong hồ sơ xe. Nút **Chạy lộ trình giả lập** gửi dần các tọa độ với nguồn `DEMO` tới Driver Service. Khách đọc lại tọa độ và thời điểm cập nhật khoảng 3 giây một lần trong lúc chuyến đang hoạt động. Khi kết thúc chuyến, API dừng cho xem vị trí hiện tại. Dữ liệu phiên bản trước có thể mang nguồn `GPS`.

Không có reverse geocoding/tìm kiếm địa chỉ tự do. Có các điểm mẫu và chọn trực tiếp trên bản đồ. OpenStreetMap cung cấp nền bản đồ, Leaflet vẽ các marker. Đường đứt A–B không phải tuyến đường do API chỉ đường trả về.

## 9. Thanh toán và chống trùng

Khách chỉ được thanh toán chuyến của mình đã `COMPLETED`. Payment Service hỏi Ride Service qua API nội bộ để kiểm tra điều kiện và lấy số tiền đã chốt. Kết quả thử có `SUCCESS` hoặc `FAILED`.

Một `rideId` có một bản ghi tổng trong `payments`. Trong cùng transaction, Payment khóa bản ghi, cập nhật kết quả và thêm một dòng vào `payment_attempts` với số thứ tự, kết quả, thời điểm và khóa yêu cầu. Khi gửi lại yêu cầu, Payment trả trạng thái hiện tại. Khách có thể thử lại bằng khóa mới sau thất bại. Khi thành công, mọi lần bấm tiếp theo đều nhận cùng biên nhận `DEMO-`.

**Không có kết nối ngân hàng, webhook nhà cung cấp, hoàn tiền thật hoặc xử lý thẻ.** Khi `DEMO_MODE=false`, API tạo thanh toán trả 503 vì chưa cấu hình nhà cung cấp thật. Tắt cờ này không biến ứng dụng thành sản phẩm thanh toán thật.

## 10. Xử lý lỗi giữa các microservice

Database transaction chỉ đảm bảo trong **một service**. Không thể giả định thao tác lưu Ride và đổi Driver là cùng một transaction.

Khi khách hủy hoặc tài xế hoàn thành, Ride cập nhật trạng thái chuyến và đặt `releasePending=true` trước. Sau đó gọi Driver để nhả xe. Nếu Driver đang ngừng, chuyến vẫn kết thúc; cờ còn lại trong DB. Tác vụ `reconcile()` chạy sau mỗi khoảng 10 giây để thử lại. Khi Driver phục hồi và nhả xe thành công, Ride xóa cờ.

```mermaid
sequenceDiagram
  participant DriverUI as Web tài xế
  participant Ride as Ride Service
  participant Driver as Driver Service (đang tắt)
  DriverUI->>Ride: POST /api/rides/{id}/complete
  Ride->>Ride: Lưu COMPLETED & releasePending=true
  Ride-xDriver: POST /internal/drivers/release/{id} (lỗi 503)
  Ride-->>DriverUI: 200 OK (chuyến đã hoàn thành, chờ đồng bộ)
  Note over Ride,Driver: Driver Service khởi động lại
  loop Mỗi 10 giây (@Scheduled reconcile)
    Ride->>Driver: POST /internal/drivers/release/{id}
    Driver-->>Ride: 200 OK (trả tài xế về AVAILABLE hoặc OFFLINE)
    Ride->>Ride: Đặt releasePending=false
  end
```

Đây là **bù trừ và đồng bộ lại đơn giản**, chưa phải nền tảng Saga đầy đủ. Chưa có broker, outbox hay cơ chế xử lý mọi chuỗi sự cố trong hệ thống thực tế. Giao diện có thông báo khi đang chờ đồng bộ tài xế.

`Reservation` ở Driver giữ dấu chuyến đã được nhả. Nếu một yêu cầu giữ xe đến muộn sau khi đã hủy, Driver từ chối, tránh hồi sinh chuyến cũ. Chuyến kẹt `REQUESTED` trên 60 giây được tác vụ định kỳ đánh dấu thất bại và nhả xe.

## 11. Xác thực và quyền

- Mật khẩu được băm BCrypt, không lưu plaintext.
- User cấp JWT HMAC-SHA256, thời hạn 2 giờ. Bốn service kiểm tra chữ ký, issuer và thời hạn.
- Khách và tài xế tự đăng ký. User Service tạo admin khi có `ADMIN_USERNAME` và `ADMIN_PASSWORD`. Biến `ADMIN_NAME` đặt tên hiển thị. Khởi động lại giữ tài khoản và mật khẩu đã băm.
- JWT gửi trong `Authorization: Bearer ...`; mỗi API quan trọng còn kiểm tra ID chủ chuyến/tài xế.
- API nội bộ cần `X-Internal-Key`. Next.js không chuyển đường `/internal/...` từ người dùng.
- Logout chỉ xóa phiên phía trình duyệt; token đã bị sao chép vẫn còn giá trị đến hết hạn. Chưa có blacklist hay refresh token.
- Cả bốn service dùng chung khóa HMAC trong bản học tập, nên ranh giới tin cậy còn rộng. Bản nâng cấp có thể dùng chữ ký bất đối xứng và quản lý khóa tốt hơn.

| Vai trò | Thao tác chính |
|---|---|
| RIDER | Đặt, hủy và thanh toán chuyến của mình. |
| DRIVER | Khai xe, vị trí và phục vụ chuyến đã gán. Bật sẵn sàng cần APPROVED. |
| ADMIN | Duyệt hoặc từ chối hồ sơ, xem chuyến, lần thanh toán và nhật ký. |
| SERVICE | Dùng khóa nội bộ để trao đổi dữ liệu cần cho ghép xe, tính tiền hoặc tra ngày đăng ký tài xế. |

Ba cửa sổ demo dùng ba phiên riêng. Tài xế lưu hồ sơ PENDING, admin xác nhận duyệt, tài xế bật sẵn sàng rồi khách mới đặt. Cuối chuyến admin đối chiếu cước đã lưu, hai lần thử thanh toán và quyết định duyệt. Driver Service khóa cùng hàng tài xế khi duyệt hoặc giữ xe. Một quyết định và dòng nhật ký của nó cùng commit hoặc cùng rollback. Thu hồi lúc đang chạy vẫn cho hoàn thành chuyến và đưa tài xế về OFFLINE khi nhả xe.

Phiên bản quản trị đã qua 13 kiểm thử JUnit. Trên từng môi trường H2 và Docker/MySQL, 61 kiểm tra API và 39 kiểm tra trình duyệt đều qua. [Điều kiện thử và kết quả](docs/KIEM_THU.md)

Hồ sơ có trước khi nâng cấp tự thành APPROVED. Thời điểm duyệt cũ để trống vì hệ thống chưa từng ghi nhận quyết định của admin. Đây là duyệt hồ sơ trong bài demo. Danh tính, giấy phép và thông tin xe ngoài thực tế chưa được xác minh.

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

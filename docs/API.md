# API RideCloud

Trình duyệt/Postman gọi base `http://localhost:3000`. Next.js proxy theo prefix. Có thể gọi trực tiếp cổng từng backend khi chạy local. Các request có JSON cần `Content-Type: application/json`.

Ngoại trừ đăng ký/đăng nhập và health, các API công khai cần `Authorization: Bearer <token>`. Header `Idempotency-Key` của đặt chuyến và thanh toán bắt buộc, dài 8–80 ký tự gồm chữ/số/`_`/`-`; tạo khóa mới cho thao tác mới, dùng lại khóa cho retry cùng thao tác.

## Danh sách API công khai

| Method | Đường dẫn | Quyền và nội dung |
|---|---|---|
| POST | `/api/users/register` | Nhận `username`, `name`, `password`, `role` RIDER/DRIVER. Chỉ trả hồ sơ công khai. Đăng nhập để lấy JWT |
| POST | `/api/users/login` | Không JWT; `username`, `password`; trả token/user/expiresAt |
| GET | `/api/users/me` | Hồ sơ tài khoản đang đăng nhập |
| GET | `/api/drivers/nearby?lat=10.7725&lng=106.6980` | Đã đăng nhập; tối đa 20 tài xế AVAILABLE trong 10 km |
| GET | `/api/drivers/me` | DRIVER; hồ sơ của chính tài xế |
| PUT | `/api/drivers/me/profile` | DRIVER; `vehicle`, `plate`; tạo hoặc sửa hồ sơ nếu không bận |
| PUT | `/api/drivers/me/availability` | DRIVER; `online` boolean; không đổi khi có chuyến |
| PUT | `/api/drivers/me/location` | DRIVER; `lat`, `lng`, `source` GPS/DEMO |
| POST | `/api/rides/quote` | Đã đăng nhập; body hai điểm như mẫu bên dưới |
| POST | `/api/rides` | RIDER; body hai điểm và Idempotency-Key |
| GET | `/api/rides` | Tối đa 50 chuyến của khách hoặc được gán cho tài xế |
| GET | `/api/rides/{id}` | Chủ chuyến hoặc tài xế được gán |
| GET | `/api/rides/{id}/tracking` | Chủ chuyến/tài xế trong chuyến đang hoạt động. Trả `{rideId,driver}`. Sau khi kết thúc trả 409 |
| POST | `/api/rides/{id}/accept` | Tài xế được gán; ASSIGNED → ACCEPTED |
| POST | `/api/rides/{id}/start` | Tài xế được gán; ACCEPTED → IN_PROGRESS |
| POST | `/api/rides/{id}/complete` | Tài xế được gán; IN_PROGRESS → COMPLETED |
| POST | `/api/rides/{id}/cancel` | Chủ chuyến; trước IN_PROGRESS |
| GET | `/api/payments/ride/{rideId}` | Chủ chuyến/tài xế được gán; chưa trả có status UNPAID |
| POST | `/api/payments` | Chủ chuyến RIDER, chuyến COMPLETED; Idempotency-Key; `rideId`, `outcome` |
| GET | `/api/system/health` | Next.js tổng hợp trạng thái bốn service, không cần JWT |

Đăng ký: username 3–30 ký tự chữ/số/`_`, password 8–72 ký tự, tên tối đa 100. Không đăng ký ADMIN. Có thể tạo tài khoản DRIVER nhưng phải tạo hồ sơ xe và bật sẵn sàng mới được phân chuyến.

## Ví dụ JSON

Đăng nhập:

```json
{"username":"khach","password":"Demo@12345"}
```

Body báo giá/đặt xe:

```json
{
  "pickupLabel": "Chợ Bến Thành",
  "pickupLat": 10.7725,
  "pickupLng": 106.6980,
  "dropoffLabel": "Nhà thờ Đức Bà",
  "dropoffLat": 10.7798,
  "dropoffLng": 106.6990
}
```

Cập nhật vị trí mẫu:

```json
{"lat":10.7750,"lng":106.6985,"source":"DEMO"}
```

Thanh toán thử — thay ID bằng ID chuyến thật vừa hoàn thành:

```json
{"rideId":"<UUID của chuyến>","outcome":"SUCCESS"}
```

Báo giá trả `viaLat`, `viaLng`, `distanceMethod: "DEMO_ROUTE"`, `distanceKm`, `ratePerKm`, `totalVnd` và `durationMinutes`. Lộ trình mẫu đi qua điểm rẽ do Ride trả. Giá bằng số km đã làm tròn đến hai chữ số nhân đơn giá. Khi đặt, Ride chốt các giá trị này và lưu tổng cước trong `fareVnd`.

Payment trả `id`, `rideId`, `amountVnd`, `status`, `attempts`, `updatedAt`, `receiptCode`, `mode: "SIMULATED"` và `history`. Mỗi phần tử trong `history` có `number`, `outcome` và `recordedAt`, sắp theo thứ tự thử. Trước lần thử đầu tiên, trạng thái là `UNPAID`, lịch sử rỗng. Giá lấy từ chuyến đã hoàn thành. Gửi lại cùng khóa giữ nguyên số lần thử, và một chuyến thành công chỉ có một biên nhận. Lịch sử của bản cũ có thể chỉ có trạng thái tổng hợp.

## API nội bộ

Chỉ gọi trực tiếp giữa backend, cần `X-Internal-Key` bằng giá trị cấu hình service. Không nhúng khóa này vào JavaScript frontend. Proxy Next.js không có route chuyển tiếp `/internal`.

| Service | Method/route | Nội dung |
|---|---|---|
| Driver | POST `/internal/drivers/reserve` | `{rideId,lat,lng}`; giữ một tài xế cho chuyến |
| Driver | POST `/internal/drivers/release/{rideId}` | Nhả giữ xe, lặp lại an toàn; trả `{ok:true}` |
| Driver | GET `/internal/drivers/{id}` | Thông tin tài xế để Ride theo dõi |
| Ride | GET `/internal/rides/{id}` | Payment kiểm tra chủ chuyến/trạng thái/giá |
| Mỗi backend | GET `/actuator/health` | Không cần khóa, chỉ trạng thái, không xuất cấu hình bí mật |

## Mã trạng thái thường gặp

| Mã | Ý nghĩa |
|---:|---|
| 200 | Thành công, kể cả tạo đối tượng trong bản demo này |
| 400 | Thiếu trường, tọa độ/khóa yêu cầu không hợp lệ |
| 401 | Chưa đăng nhập, token không hợp lệ, sai mật khẩu hoặc thiếu khóa nội bộ |
| 403 | Đăng nhập rồi nhưng sai vai trò/không sở hữu chuyến |
| 404 | Không tìm thấy hồ sơ/chuyến |
| 409 | Trạng thái không cho phép, trùng tài khoản/chuyến, không có xe rảnh hoặc xung đột cập nhật |
| 503 | Dịch vụ liên quan không phản hồi hoặc thanh toán mô phỏng đang tắt |

## Kiểm tra bằng DevTools dễ nhất

Mở trình duyệt → F12 → Network → Fetch/XHR. Đặt một chuyến rồi xem request `/api/rides`: method, JSON đầu vào, Idempotency-Key, response có status và fareVnd. Không đưa JWT hoặc khóa thật vào báo cáo công khai; ảnh minh chứng chỉ cần dữ liệu demo và các trường nghiệp vụ.

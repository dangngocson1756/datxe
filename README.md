# RideCloud — Ứng dụng gọi xe, nhóm 8

Bản demo cho môn **Điện toán đám mây**, xây mới theo đề: đặt xe, định vị tài xế, tính phí chuyến đi, thanh toán; tách **User Service, Ride Service, Payment Service, Driver Service**.

Frontend Next.js/TypeScript, backend Java 21/Spring Boot. Mỗi backend chạy bằng một tiến trình/JAR riêng. Chế độ Docker dùng bốn database và bốn tài khoản riêng trong một máy chủ MySQL. Chế độ chạy trực tiếp dùng bốn file H2 riêng, lưu dữ liệu sau khi tắt máy.

**Phạm vi demo**

- **Định vị.** Nút **Cập nhật GPS của tôi** xin quyền Geolocation và gửi tọa độ trình duyệt cung cấp tới Driver Service. Khách đọc lại vị trí qua Ride Service. Nút **Chạy lộ trình giả lập** tạo các tọa độ mẫu giữa hai điểm. Độ chính xác của vị trí thiết bị phụ thuộc trình duyệt và phần cứng.
- **Cước.** Ride Service tính tiền trên máy chủ. Quãng đường dùng khoảng cách đường chim bay nhân 1,25 và thời gian là ước tính. Đường A–B trên bản đồ minh họa hai đầu chuyến.
- **Thanh toán.** Payment Service ghi giao dịch mô phỏng và biên nhận vào database. Chuyến ở trạng thái hoàn thành mới được thanh toán. Bản này chưa kết nối ngân hàng hoặc môi trường thử nghiệm (sandbox) của nhà cung cấp thanh toán.

Nếu thầy yêu cầu tính cước theo đường bộ thực, dùng sandbox thanh toán hoặc có URL cloud, nhóm cần xác nhận tiêu chí cụ thể. Cấu hình chạy trên VM Google Cloud/Azure có trong `docs/TRIEN_KHAI_CLOUD.md`.

## 1. Chạy nhanh trên Windows — không cần Docker

Cài **JDK 21**, **Node.js 22**, **Python 3.10+**. JDK bao gồm trình biên dịch `javac`; chỉ cài Java Runtime sẽ không build được. Để lần đầu tải thư viện và ảnh bản đồ, máy cần Internet.

Giải nén ZIP, mở thư mục `RideCloud_Nhom8` bằng VS Code. Mở terminal tại thư mục có `start_local.bat` và chạy:

```powershell
java -version
javac -version
node --version
python --version
python scripts/run_local.py
```

Hoặc mở `start_local.bat`. Nếu Windows chỉ nhận lệnh `py`, dùng `py scripts/run_local.py` trong terminal.

Script tự build backend bằng Maven Wrapper, cài frontend nếu chưa có `node_modules`, tạo khóa riêng cho máy, khởi động bốn backend, sau đó chạy Next.js. Chờ hiện backend sẵn sàng và Next.js Ready, mở **http://localhost:3000**. Lần đầu phải tải thư viện nên lâu hơn những lần sau.

Những lần tiếp theo, nếu chưa sửa Java:

```powershell
python scripts/run_local.py --no-build
```

Dừng toàn bộ bằng `Ctrl+C` tại terminal đang chạy. Dữ liệu local nằm ở `data/`, log tại `data/logs/`. Không gửi thư mục này cùng bài nộp vì chứa dữ liệu và khóa phiên.

Nếu chỉ muốn chạy backend để debug trong IDE:

```powershell
python scripts/run_local.py --backend-only
```

Sau đó ở terminal khác: `cd frontend`, `npm ci`, `npm run dev`.

## 2. Tài khoản và demo một chuyến

Tất cả tài khoản mẫu có mật khẩu **`Demo@12345`**. Đây là tài khoản công khai dành riêng cho demo.

| Tên đăng nhập | Vai trò | Xe mẫu |
|---|---|---|
| `khach` | Khách hàng | — |
| `taixe1` | Tài xế Minh An | Toyota Vios / DEMO-001 |
| `taixe2` | Tài xế Hoàng Nam | Hyundai Accent / DEMO-002 |
| `taixe3` | Tài xế Thanh Bình | Kia Soluto / DEMO-003 |

1. Cửa sổ A đăng nhập **Khách demo**. Chọn Chợ Bến Thành → Nhà thờ Đức Bà, xem cước rồi đặt chuyến.
2. Cửa sổ B, nên dùng ẩn danh hoặc trình duyệt khác, đăng nhập tài xế **được phân công trên màn hình A**. Dữ liệu mới thường phân `taixe1` vì gần nhất.
3. Tài xế chọn **Nhận chuyến → Bắt đầu chuyến → Chạy lộ trình giả lập → Hoàn thành chuyến**.
4. Khách quan sát vị trí/trạng thái, chọn **Thanh toán thử nghiệm**. Có thể thử thất bại trước rồi xác nhận thành công.
5. Mở **Chuyến của tôi** và **Hệ thống demo**. Xem hướng dẫn thuyết trình tại [docs/DEMO_VA_CAU_HOI.md](docs/DEMO_VA_CAU_HOI.md).

Ứng dụng lưu phiên ở `sessionStorage`, riêng từng tab/cửa sổ. Tránh dùng hai tab sao chép trực tiếp từ nhau nếu chúng đang chứa cùng phiên đăng nhập; cửa sổ ẩn danh giúp dễ phân biệt.

## 3. Chạy Docker Compose

Cần Docker Engine hoặc Docker Desktop đang chạy, lệnh `docker compose` và Python. Java, Node.js và MySQL chạy trong các container hoặc trong các bước build image.

```powershell
python scripts/setup_env.py
docker compose config --quiet
docker compose --parallel 1 build
docker compose up -d --wait --wait-timeout 600
docker compose ps
```

Cách build tuần tự ở trên giảm bộ nhớ dùng lúc biên dịch.

Mở **http://localhost:3000** khi các container đã healthy. Xem lỗi bằng `docker compose logs --tail=100`. Dừng bằng `docker compose down`; lệnh này giữ volume dữ liệu. **Không thêm `-v` nếu muốn giữ chuyến/tài khoản.** `.env` được script sinh một lần; đừng tạo lại khóa/mật khẩu khi đang dùng volume MySQL cũ.

Để mở lại bản đã build, chạy `docker compose up -d --no-build --wait --wait-timeout 600`. Lệnh trả về ngay khi các container sẵn sàng. Mốc 600 giây dành cho lần khởi động chậm trên Windows. Mở [trang kiểm tra bốn backend](http://localhost:3000/api/system/health) hoặc chọn **Hệ thống demo** trong web. [Kết quả kiểm thử trên Windows](docs/KIEM_THU.md)

## 4. Cổng và cấu trúc

| Thành phần | Cổng local | Trách nhiệm |
|---|---:|---|
| Next.js | 3000 | Giao diện và proxy API cùng miền |
| User Service | 8081 | Đăng ký, đăng nhập, JWT, hồ sơ |
| Driver Service | 8082 | Hồ sơ xe, sẵn sàng, vị trí, giữ/nhả tài xế |
| Ride Service | 8083 | Báo giá, đặt chuyến, trạng thái, điều phối |
| Payment Service | 8084 | Giao dịch mô phỏng, biên nhận, chống trùng |

Trong Docker, backend và MySQL chỉ mở trong mạng container; máy chủ chỉ xuất cổng frontend. Trình duyệt gọi `/api/...` vào Next.js, Next.js chuyển tới service tương ứng.

| Thư mục/file | Nên đọc để hiểu |
|---|---|
| `backend/*-service/src/main/java/...` | Controller, service, entity, repository của mỗi dịch vụ |
| `backend/common/` | Xác thực, DTO giao tiếp, HTTP client, công thức địa lý dùng chung |
| `frontend/app/page.tsx` | Phiên đăng nhập, chuyến đang chọn và thao tác của khách/tài xế |
| `frontend/components/LoginScreen.tsx`, `RideHistory.tsx`, `PaymentSummary.tsx` | Đăng nhập, lịch sử và trạng thái thanh toán của từng chuyến |
| `frontend/components/TripMap.tsx` | Bản đồ, điểm đón/đến, marker tài xế |
| `frontend/app/api/[...path]/route.ts` | Proxy API qua một cổng |
| `compose.yaml`, `docker/` | Container, network, database, healthcheck |
| `scripts/` | Chạy local, sinh cấu hình, kiểm thử |
| `docs/` | Giải thích, demo, API, cloud, kết quả kiểm thử |

## 5. Kiểm thử và tài liệu báo cáo

Bản sửa ngày **03/12/2026** đã qua **4 kiểm thử JUnit**, **40 kiểm tra API trên H2** và **24 kiểm tra trình duyệt trên H2**. Hai cửa sổ khách và tài xế đi hết một chuyến, thử thanh toán thất bại rồi thành công và xem lại lịch sử. Các kiểm tra còn bao gồm lỗi kết nối Payment, đổi chuyến khi phản hồi cũ đang về, chuyển tài khoản và màn hình rộng 390 px. Bản production của Next.js và bước kiểm tra TypeScript đều thành công.

Trên **Docker/MySQL**, chuyến Bến Thành → Nhà thờ Đức Bà của khách `khach` có cước **22.000 đ**, biên nhận **`DEMO-82CC73AC`**. Sau lần mô phỏng thất bại, bốn yêu cầu thành công gửi đồng thời đều trả về cùng một giao dịch. Lịch sử và biên nhận còn nguyên sau khi cả sáu container khởi động lại. Khi dừng riêng Payment, web ẩn biên nhận cũ và chặn thanh toán. Khi Payment hoạt động lại, biên nhận xuất hiện trở lại. Mở **Khách demo → Chuyến của tôi** và chọn chuyến để đối chiếu. [Chi tiết kiểm thử](docs/KIEM_THU.md)

- [Giải thích từ cơ bản đến luồng code](docs/GIAI_THICH_DE_BAO_CAO.md).
- [Kịch bản demo và câu hỏi thầy có thể hỏi](docs/DEMO_VA_CAU_HOI.md).
- [API và mẫu request](docs/API.md).
- [Triển khai Google Cloud / Azure](docs/TRIEN_KHAI_CLOUD.md).
- [Cách tái lập kiểm thử và giới hạn](docs/KIEM_THU.md).
- [Nguồn chính thức để tham khảo](docs/NGUON_THAM_KHAO.md).

Không có Redis, Kafka, Kubernetes, ứng dụng điện thoại native hoặc cổng thanh toán thật trong bản này. Chúng không xuất hiện trong phần yêu cầu đề mà nhóm đã cung cấp. Dùng bốn service nhỏ để tập trung giải thích được ranh giới dữ liệu, giao tiếp mạng, container và cách triển khai.

## 6. Lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
|---|---|
| Không thấy `java`, `javac`, `node`, `python` | Cài đúng công cụ, mở terminal mới và kiểm tra PATH |
| Cổng đang được dùng | Tắt lần chạy cũ bằng Ctrl+C; không mở hai runner local cùng lúc |
| Service không khởi động | Xem `data/logs/user.log`, `driver.log`, `ride.log`, `payment.log` |
| GPS bị từ chối | Cấp quyền vị trí; dùng localhost hoặc HTTPS trên cloud |
| Không có tài xế quanh PTIT | Tài xế mẫu ở trung tâm TP.HCM; đặt gần Bến Thành để demo hoặc cập nhật vị trí tài xế |
| Khách thấy tài xế khác với cửa sổ đang đăng nhập | Đăng nhập đúng `taixe1/2/3` theo xe được phân, không mặc định luôn tài xế 1 |
| Bản đồ nền xám | Kiểm tra Internet/khả năng truy cập tile.openstreetmap.org; dịch vụ bản đồ ngoài có thể bị chặn |
| Chưa hiện trạng thái mới | Chờ khoảng 3 giây hoặc bấm làm mới; đây là polling qua HTTP |
| Thanh toán chưa bấm được | Đăng nhập đúng khách đã đặt chuyến và đợi tài xế hoàn thành. Nếu thấy “Chưa lấy được trạng thái thanh toán”, chọn **Thử lại** sau khi Payment hoạt động trở lại. Web chỉ cho trả khi Payment xác nhận chưa trả hoặc lần trước thất bại. |
| Đã sửa Java mà giao diện vẫn như cũ | Chạy lại bỏ `--no-build` để đóng gói JAR mới |

# RideCloud — Ứng dụng gọi xe, nhóm 8

Bản demo cho môn **Điện toán đám mây**, xây mới theo đề: đặt xe, định vị tài xế, tính phí chuyến đi, thanh toán; tách **User Service, Ride Service, Payment Service, Driver Service**.

Frontend Next.js/TypeScript, backend Java 21/Spring Boot. Mỗi backend chạy bằng một tiến trình/JAR riêng. Chế độ Docker dùng bốn database và bốn tài khoản riêng trong một máy chủ MySQL. Chế độ chạy trực tiếp dùng bốn file H2 riêng, lưu dữ liệu sau khi tắt máy.

**Phạm vi demo**

- **Tài khoản.** Khách và tài xế có hai lối đăng ký riêng. Sau khi tạo tài khoản, người dùng nhập lại mật khẩu để đăng nhập. Tài xế thêm thông tin xe và bật sẵn sàng trước khi nhận chuyến.
- **Định vị mô phỏng.** Tài xế chọn điểm đứng, sau đó có thể cho xe di chuyển dọc lộ trình. Driver Service lưu tọa độ và thời điểm cập nhật. Khách xem vị trí trong lúc chuyến còn hoạt động. Web dùng các địa điểm mẫu hoặc điểm chọn trên bản đồ, không cần quyền vị trí thiết bị.
- **Cước theo quãng đường.** Ride Service cộng chiều dài hai đoạn nối điểm đón, điểm rẽ và điểm đến của lộ trình mô phỏng. Hệ thống làm tròn quãng đường đến 0,01 km rồi nhân **8.000 đ/km**. Ví dụ 2,20 km có cước **17.600 đ**. Giá chốt khi đặt và giữ nguyên trong lịch sử. Số phút hiển thị chỉ là ước tính. Lộ trình này chưa có dữ liệu dẫn đường thực tế.
- **Thanh toán mô phỏng.** Chỉ khách đã đặt mới có thể trả cước của chuyến đã hoàn thành. Payment lấy số tiền từ Ride, ghi từng lần thử cùng kết quả và thời điểm, cấp một biên nhận khi thành công và chống gửi trùng. Giao dịch được lưu trong database của Payment. Bản local không kết nối ngân hàng hoặc sandbox bên ngoài.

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

1. Mở [RideCloud](http://localhost:3000) ở cửa sổ thường. Bấm **Đăng ký khách hàng**, tạo tài khoản bằng tên thử rồi đăng nhập.
2. Mở cùng địa chỉ ở cửa sổ ẩn danh. Chọn **Đăng ký tài xế**, tạo tài khoản khác rồi đăng nhập. Nhập tên xe và biển số mẫu, bấm **Lưu hồ sơ xe**.
3. Tài xế chọn **Vị trí đón khách mô phỏng → PTIT · Man Thiện** và bật **Sẵn sàng nhận chuyến**. Ở cửa sổ khách, chọn điểm đón **PTIT · Man Thiện**, điểm đến **Landmark 81**, mở **Xem cách tính giá** rồi đặt. Ride ghép tài xế rảnh gần điểm đón nhất.
4. Tài xế chọn **Nhận chuyến → Bắt đầu chuyến → Chạy lộ trình giả lập**. Khách có thể quan sát xe di chuyển. Khi xe đến nơi, tài xế bấm **Hoàn thành chuyến**.
5. Khách mở **Thanh toán thử nghiệm**, thử kết quả thất bại, rồi mở lại để xác nhận thành công. Vào **Chuyến của tôi → Chi tiết** để xem cước, từng lần thử và biên nhận. Đăng xuất rồi đăng nhập lại để đối chiếu.

Các tài khoản mẫu có sẵn vẫn đăng nhập qua biểu mẫu bình thường, với mật khẩu công khai dành cho demo **`Demo@12345`**.

| Tên đăng nhập | Vai trò | Xe mẫu |
|---|---|---|
| `khach` | Khách hàng | — |
| `taixe1` | Tài xế Minh An | Toyota Vios / DEMO-001 |
| `taixe2` | Tài xế Hoàng Nam | Hyundai Accent / DEMO-002 |
| `taixe3` | Tài xế Thanh Bình | Kia Soluto / DEMO-003 |

Chuyến tạo bằng phiên bản trước giữ cước và biên nhận lúc đặt. Một số chuyến cũ chỉ có tổng số lần thử và lần cập nhật gần nhất.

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

Phiên bản đăng ký hai vai trò và tính cước theo quãng đường đã qua **5/5 kiểm thử JUnit, 47/47 kiểm tra API trên H2 và 30/30 kiểm tra trình duyệt trên H2**. Hai cửa sổ Chrome dùng hai tài khoản vừa đăng ký, đi trọn chuyến PTIT · Man Thiện → Landmark 81. Quãng đường mô phỏng **12,96 km**, cước **103.680 đ**. Lịch sử có cả lần thất bại lẫn lần thành công. Bộ kiểm thử cũng ngắt đường đọc Payment, chuyển tài khoản, hủy chuyến, mở lại biên nhận khi phản hồi đặt xe đến muộn và kiểm tra giao diện rộng 390 px. Bản production Next.js và TypeScript đều build thành công.

Trên Docker/MySQL, cả 30 kiểm tra giao diện đều qua. Sau khi dừng và khởi động lại cả sáu container, cùng tài khoản vẫn xem được cước, từng lần thanh toán và biên nhận. Hai chuyến theo biểu cước cũ vẫn giữ nguyên 22.000 đ mỗi chuyến. [Nhật ký và lệnh kiểm thử](docs/KIEM_THU.md)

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
| Không có tài xế quanh PTIT | Kiểm tra hồ sơ xe, chọn PTIT làm vị trí mô phỏng và bật sẵn sàng ở cửa sổ tài xế |
| Khách thấy tài xế khác với cửa sổ đang đăng nhập | Kiểm tra tên và biển số xe được phân. Muốn demo với tài xế vừa đăng ký, chọn cùng địa điểm cho vị trí xe và điểm đón trước khi đặt |
| Bản đồ nền xám | Kiểm tra Internet/khả năng truy cập tile.openstreetmap.org; dịch vụ bản đồ ngoài có thể bị chặn |
| Chưa hiện trạng thái mới | Chờ khoảng 3 giây hoặc bấm làm mới; đây là polling qua HTTP |
| Thanh toán chưa bấm được | Đăng nhập đúng khách đã đặt chuyến và đợi tài xế hoàn thành. Nếu thấy “Chưa lấy được trạng thái thanh toán”, chọn **Thử lại** sau khi Payment hoạt động trở lại. Web chỉ cho trả khi Payment xác nhận chưa trả hoặc lần trước thất bại. |
| Đã sửa Java mà giao diện vẫn như cũ | Chạy lại bỏ `--no-build` để đóng gói JAR mới |

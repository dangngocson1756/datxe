# RideCloud — Ứng dụng gọi xe, nhóm 8

Bản demo cho môn **Điện toán đám mây**, xây mới theo đề: đặt xe, định vị tài xế, tính phí chuyến đi, thanh toán; tách **User Service, Ride Service, Payment Service, Driver Service**.

Frontend Next.js/TypeScript, backend Java 21/Spring Boot. Mỗi backend chạy bằng một tiến trình/JAR riêng. Chế độ Docker dùng bốn database và bốn tài khoản riêng trong một máy chủ MySQL. Chế độ chạy trực tiếp dùng bốn file H2 riêng, lưu dữ liệu sau khi tắt máy.

**Phạm vi demo**

- **Tài khoản.** Khách và tài xế đăng ký riêng rồi đăng nhập. Hồ sơ xe mới chờ quản trị viên duyệt. Tài xế đã duyệt chọn vị trí và bật sẵn sàng để nhận chuyến.
- **Định vị mô phỏng.** Tài xế chọn điểm đứng, sau đó có thể cho xe di chuyển dọc lộ trình. Driver Service lưu tọa độ và thời điểm cập nhật. Khách xem vị trí trong lúc chuyến còn hoạt động. Web dùng các địa điểm mẫu hoặc điểm chọn trên bản đồ, không cần quyền vị trí thiết bị.
- **Cước theo quãng đường (kiểu giá mở cửa).** Ride Service cộng chiều dài hai đoạn nối điểm đón, điểm rẽ và điểm đến của lộ trình mô phỏng, làm tròn đến 0,01 km. Biểu giá mặc định áp dụng **15.000 đ cho 2 km đầu** (chuyến ≤ 2 km trả tối thiểu 15.000 đ) và **8.000 đ/km** cho phần quãng đường tiếp theo (chỉnh được qua `FARE_BASE_VND`, `FARE_BASE_KM`, `FARE_RATE_PER_KM`). Ví dụ 2,20 km có cước **16.600 đ**; tuyến PTIT · Man Thiện → Landmark 81 dài 12,96 km có cước **102.680 đ**. Giá chốt khi đặt và giữ nguyên trong lịch sử. Số phút hiển thị chỉ là ước tính. Lộ trình này chưa có dữ liệu dẫn đường thực tế.
- **Thanh toán mô phỏng.** Chỉ khách đã đặt mới có thể trả cước của chuyến đã hoàn thành. Payment lấy số tiền từ Ride, ghi từng lần thử cùng kết quả và thời điểm, cấp một biên nhận khi thành công và chống gửi trùng. Giao dịch được lưu trong database của Payment. Bản local không kết nối ngân hàng hoặc sandbox bên ngoài.

Nếu thầy yêu cầu tính cước theo đường bộ thực, dùng sandbox thanh toán hoặc có URL cloud, nhóm cần xác nhận tiêu chí cụ thể. Cấu hình chạy trên VM Google Cloud/Azure có trong `docs/TRIEN_KHAI_CLOUD.md`.

## 1. Chạy nhanh trên Windows — không cần Docker

Cài **JDK 21**, **Node.js 22**, **Python 3.10+**. JDK bao gồm trình biên dịch `javac`; chỉ cài Java Runtime sẽ không build được. Để lần đầu tải thư viện và ảnh bản đồ, máy cần Internet.

Mở thư mục `RideCloud_Nhom8` bằng VS Code. Với database mới, đặt hai biến admin theo mục 2 trước lần chạy đầu để có tài khoản duyệt tài xế. Mở terminal tại thư mục có `start_local.bat` và chạy các lệnh dưới đây.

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

## 2. Tài khoản, quyền và demo ba cửa sổ

| Vai trò | Quyền |
|---|---|
| `RIDER` | Đặt, theo dõi, hủy và thanh toán chuyến của mình khi đủ điều kiện. |
| `DRIVER` | Khai xe và vị trí. Sau khi được duyệt có thể bật sẵn sàng, nhận và hoàn thành chuyến được gán. |
| `ADMIN` | Duyệt hoặc từ chối hồ sơ có lý do, xem chuyến, từng lần thanh toán và 50 dòng nhật ký gần nhất. |
| `SERVICE` | Gọi API nội bộ bằng `X-Internal-Key`. Đây là danh tính giữa backend. |

**Cấu hình admin.** Với Docker, chạy `python scripts/setup_env.py`, mở tệp `.env` riêng của máy và thêm `ADMIN_USERNAME`, `ADMIN_PASSWORD` cùng `ADMIN_NAME` nếu muốn đặt tên hiển thị. Mẫu tên biến ở [.env.example](.env.example). Tên đăng nhập gồm 3–30 chữ, số hoặc dấu gạch dưới. Mật khẩu riêng cần ít nhất 8 ký tự và tối đa 72 byte UTF-8. Dùng hai biến để tạo admin lần đầu. Nếu bỏ trống cả hai, User Service bỏ qua bước tạo. Tên trùng tài khoản khách hoặc tài xế cần đổi sang tên khác.

Với **H2 local**, đặt biến ngay trong terminal chạy ứng dụng. PowerShell sẽ ẩn mật khẩu khi nhập.

```powershell
$env:ADMIN_USERNAME = "admin_nhom8"
$env:ADMIN_PASSWORD = [Net.NetworkCredential]::new("", (Read-Host "Mật khẩu admin" -AsSecureString)).Password
python scripts/run_local.py
```

User Service chỉ băm và lưu mật khẩu khi tạo tài khoản. Khởi động lại hoặc đổi giá trị biến môi trường vẫn giữ mật khẩu đã lưu. Bật một bản mới trên database trống cần ít nhất một admin để duyệt tài xế.

1. Mở [RideCloud](http://localhost:3000) ở cửa sổ thường. Bấm **Đăng ký khách hàng**, tạo tài khoản bằng tên thử rồi đăng nhập.
2. Mở cùng địa chỉ ở cửa sổ ẩn danh. Chọn **Đăng ký tài xế**, tạo tài khoản khác rồi đăng nhập. Nhập tên xe và biển số mẫu, bấm **Lưu hồ sơ xe**.
3. Mở cửa sổ thứ ba bằng hồ sơ trình duyệt khác. Admin đăng nhập cùng biểu mẫu, mở **Tài xế chờ duyệt**, tìm tên đăng nhập và biển số, bấm **Duyệt → Xác nhận duyệt**. Cửa sổ tài xế tự cập nhật. Tài xế chọn **PTIT · Man Thiện** và bật **Sẵn sàng nhận chuyến**. Khách chọn điểm đón đó và **Landmark 81**, xem giá rồi đặt.
4. Tài xế chọn **Nhận chuyến → Bắt đầu chuyến → Chạy lộ trình giả lập**. Khách có thể quan sát xe di chuyển. Khi xe đến nơi, tài xế bấm **Hoàn thành chuyến**.
5. Khách mở **Thanh toán thử nghiệm**, thử kết quả thất bại, rồi mở lại để xác nhận thành công. Vào **Chuyến của tôi → Chi tiết** để xem cước, từng lần thử và biên nhận. Đăng xuất rồi đăng nhập lại để đối chiếu.
6. Admin đối chiếu mã chuyến ở các tab **Chuyến đi** và **Thanh toán**, rồi mở **Nhật ký** xem người duyệt và thời điểm. Trong tab tài xế, lọc **Đã duyệt** để thu hồi có lý do, hoặc **Đã từ chối** để duyệt lại.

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
# Đặt biến admin trong .env trước lần khởi động dùng quản trị.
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
| Driver Service | 8082 | Hồ sơ xe, duyệt, nhật ký admin, vị trí, giữ/nhả tài xế |
| Ride Service | 8083 | Báo giá, đặt chuyến, trạng thái, điều phối |
| Payment Service | 8084 | Giao dịch mô phỏng, biên nhận, chống trùng |

Trong Docker, backend và MySQL chỉ mở trong mạng container; máy chủ chỉ xuất cổng frontend. Trình duyệt gọi `/api/...` vào Next.js, Next.js chuyển tới service tương ứng.

| Thư mục/file | Nên đọc để hiểu |
|---|---|
| `backend/*-service/src/main/java/...` | Controller, service, entity, repository của mỗi dịch vụ |
| `backend/common/` | Xác thực, DTO giao tiếp, HTTP client, công thức địa lý dùng chung |
| `frontend/app/page.tsx` | Phiên đăng nhập, chuyến đang chọn và thao tác của khách/tài xế |
| `frontend/components/AdminScreen.tsx` | Bốn tab quản trị, lọc hồ sơ và xác nhận quyết định |
| `frontend/components/LoginScreen.tsx`, `RideHistory.tsx`, `PaymentSummary.tsx` | Đăng nhập, lịch sử và trạng thái thanh toán của từng chuyến |
| `frontend/components/TripMap.tsx` | Bản đồ, điểm đón/đến, marker tài xế |
| `frontend/app/api/[...path]/route.ts` | Proxy API qua một cổng |
| `compose.yaml`, `docker/` | Container, network, database, healthcheck |
| `scripts/` | Chạy local, sinh cấu hình, kiểm thử |
| `docs/` | Giải thích, demo, API, cloud, kết quả kiểm thử |

### Ngôn ngữ và vai trò trong repository

Thanh **Languages** của GitHub thống kê theo tổng số byte của mọi tệp được git theo dõi, bao gồm cả script hỗ trợ và kiểm thử:

| Ngôn ngữ | Thư mục / tệp chính | Vai trò | Chạy trên production? |
|---|---|---|---|
| TypeScript | `frontend/` | Giao diện Next.js và route proxy `/api/*` | Có |
| Java | `backend/` | Bốn microservice Spring Boot và thư viện `common` | Có |
| CSS | `frontend/app/globals.css` | Giao diện web và bố cục responsive | Có |
| Shell | `docker/mysql/01-init.sh` | Khởi tạo bốn database và bốn user MySQL | Hạ tầng Docker |
| Python | `scripts/` | Sinh `.env`, chạy local, đối chiếu nâng cấp và kiểm thử API | Không (công cụ & test) |
| JavaScript | `tests/ui/check_ui.cjs` | Kiểm thử tự động ba phiên trình duyệt với Playwright | Không (kiểm thử) |

## 5. Đóng gói bài nộp sạch (tránh lộ secret và file rác)

Tuyệt đối **không** nén trực tiếp cả thư mục `RideCloud_Nhom8` để nộp bài hoặc copy lên máy chủ vì thư mục làm việc chứa `.env` (khóa `JWT_SECRET`, `INTERNAL_KEY`, mật khẩu MySQL), `data/` (`local-secrets.json`, file H2, log), `node_modules/`, `target/`, `.next/` và các tệp tạm hệ điều hành (như `*.winmd`).

Dùng `git archive` để tạo gói ZIP chỉ gồm mã nguồn, cấu hình mẫu và tài liệu đã được git theo dõi:

```powershell
git archive --format=zip --prefix=RideCloud_Nhom8/ -o ../RideCloud_Nhom8_nop_bai.zip HEAD
```

Kiểm tra nhanh nội dung file ZIP trước khi nộp để chắc chắn không có `.env`, `data/`, `local-secrets.json`, `*.mv.db`, `*.log` hay `*.winmd`:

```powershell
python -c "import zipfile; z=zipfile.ZipFile('../RideCloud_Nhom8_nop_bai.zip'); print([n for n in z.namelist() if any(k in n for k in ('.env','local-secrets','.mv.db','.log','.winmd','node_modules','/target/'))])"
```

Nếu danh sách in ra rỗng `[]` là đạt. Nếu trước đây từng gửi tệp `.env` hoặc `local-secrets.json` ra ngoài, hãy tạo lại bộ khóa mới bằng `python scripts/setup_env.py` trên môi trường sạch.

## 6. Kiểm thử và tài liệu báo cáo

- **15/15 JUnit** đã qua (`mvn -B test` trong container Maven JDK 21: 4 ca `AdminAccountTest`, 4 ca `DriverApprovalTest`, 7 ca `FareCalculatorTest`).
- **62/62 API Docker/MySQL** đã qua (`python scripts/check_all.py --docker --build` với 4 backend container và MySQL 8.4 cô lập).
- **39/39 giao diện Chrome** đã qua trên Next.js production build + 4 backend Docker/MySQL thử nghiệm. Next.js production (`npm run build`) và TypeScript (`tsc --noEmit`) đều qua.
- Tuyến PTIT · Man Thiện → Landmark 81 dài **12,96 km**, áp dụng giá mở cửa **15.000 đ** (2 km đầu) + 10,96 km × 8.000 đ/km = **102.680 đ**. Chuyến ngắn ≤ 2 km trả tối thiểu **15.000 đ**. Lịch sử ghi lần thanh toán thất bại rồi thành công, cả hai xuất hiện ở tab quản trị. *(Bộ test local H2 trước đây ghi nhận 61/61 API và 39/39 UI ở mốc `feature/admin`; sau khi đổi biểu giá mở cửa chỉ mới chạy lại trên Maven JUnit + Docker/MySQL.)* [Nhật ký và lệnh kiểm thử](docs/KIEM_THU.md)

Khi nâng cấp volume MySQL đang dùng, **6/6 tài xế cũ** có trạng thái APPROVED. Hai chuyến có cước cũ **22.000 đ** (và các chuyến mốc trước 103.680 đ) giữ nguyên số tiền và biên nhận. Tài xế tạo hồ sơ mới bắt đầu ở PENDING, kể cả xe mẫu khi khởi tạo database trống. Sau khi dừng và mở lại đủ sáu container, dữ liệu của bảy bảng khớp trước và sau, gồm cả biên nhận và nhật ký quản trị. [Hiện trạng và dữ liệu đã đối chiếu](docs/TONG_HOP_HIEN_TRANG.md)

- [Giải thích từ cơ bản đến luồng code](docs/GIAI_THICH_DE_BAO_CAO.md).
- [Kịch bản demo và câu hỏi thầy có thể hỏi](docs/DEMO_VA_CAU_HOI.md).
- [API và mẫu request](docs/API.md).
- [Triển khai Google Cloud / Azure](docs/TRIEN_KHAI_CLOUD.md).
- [Cách tái lập kiểm thử và giới hạn](docs/KIEM_THU.md).
- [Nguồn chính thức để tham khảo](docs/NGUON_THAM_KHAO.md).

Không có Redis, Kafka, Kubernetes, ứng dụng điện thoại native hoặc cổng thanh toán thật trong bản này. Chúng không xuất hiện trong phần yêu cầu đề mà nhóm đã cung cấp. Dùng bốn service nhỏ để tập trung giải thích được ranh giới dữ liệu, giao tiếp mạng, container và cách triển khai.

## 7. Lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
|---|---|
| Không thấy `java`, `javac`, `node`, `python` | Cài đúng công cụ, mở terminal mới và kiểm tra PATH |
| Cổng đang được dùng | Tắt lần chạy cũ bằng Ctrl+C; không mở hai runner local cùng lúc |
| Service không khởi động | Xem `data/logs/user.log`, `driver.log`, `ride.log`, `payment.log` |
| Không có tài xế quanh PTIT | Kiểm tra hồ sơ đã duyệt, chọn PTIT làm vị trí mô phỏng và bật sẵn sàng ở cửa sổ tài xế |
| Khách thấy tài xế khác với cửa sổ đang đăng nhập | Kiểm tra tên và biển số xe được phân. Muốn demo với tài xế vừa đăng ký, chọn cùng địa điểm cho vị trí xe và điểm đón trước khi đặt |
| Bản đồ nền xám | Kiểm tra Internet/khả năng truy cập tile.openstreetmap.org; dịch vụ bản đồ ngoài có thể bị chặn |
| Chưa hiện trạng thái mới | Chờ khoảng 3 giây hoặc bấm làm mới; đây là polling qua HTTP |
| Thanh toán chưa bấm được | Đăng nhập đúng khách đã đặt chuyến và đợi tài xế hoàn thành. Nếu thấy “Chưa lấy được trạng thái thanh toán”, chọn **Thử lại** sau khi Payment hoạt động trở lại. Web chỉ cho trả khi Payment xác nhận chưa trả hoặc lần trước thất bại. |
| Đã sửa Java mà giao diện vẫn như cũ | Chạy lại bỏ `--no-build` để đóng gói JAR mới |

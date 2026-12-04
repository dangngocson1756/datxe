# Kiểm thử và giới hạn xác minh

## Cập nhật biểu giá mở cửa & tối ưu hạ tầng (Giai đoạn 1) · 04/12/2026

| Phép kiểm | Môi trường và kết quả |
|---|---|
| `mvn -B test` (container `maven:3.9-eclipse-temurin-21`) | Java 21. **15/15 JUnit** gồm 4 ca `AdminAccountTest`, 4 ca `DriverApprovalTest` và 7 ca `FareCalculatorTest` (cước tối thiểu 15.000 đ trong 2 km đầu, 8.000 đ/km tiếp theo, đối xứng hai chiều, cấu hình tùy chỉnh và đầu vào sai). |
| `python scripts/check_all.py --docker --build` | Bốn backend container mới build và bốn database MySQL cô lập. **62/62** kiểm tra nghiệp vụ và HTTP (bao gồm kiểm tra chuyến ≤ 2 km trả 15.000 đ và chuyến 2,20 km trả 16.600 đ). [Kết quả MySQL](test-results-mysql.json) |
| `npm run typecheck`, `npm run build` & `node tests/ui/check_ui.cjs` | Next.js production + TypeScript build thành công. Ba phiên Chrome (1440×1000 và 390×844) với 4 backend Docker/MySQL cô lập qua **39/39** (tuyến PTIT · Man Thiện → Landmark 81 dài 12,96 km, cước **102.680 đ**, hiển thị giá mở cửa 15.000 đ/2 km đầu + 10,96 km × 8.000 đ/km). [Chrome MySQL](ui-test-results-mysql.json) |
| `docker compose config --quiet` | Đạt cả `compose.yaml` lẫn cấu hình kết hợp `compose.cloud.yml`. |

*Ghi chú:* Bộ test H2 runner trực tiếp trên máy Windows (`scripts/check_all.py` không có `--docker` và `scripts/check_browser.py`) chưa chạy lại sau thay đổi biểu giá vì máy hiện không có JDK trong PATH; toàn bộ 15 ca JUnit vẫn chạy trực tiếp với H2 trong container Maven.

## Bản quản trị trên nhánh `feature/admin` (mốc trước biểu giá mở cửa) · 04/12/2026

| Phép kiểm | Môi trường và kết quả |
|---|---|
| Maven `package` | Java 21. **13/13 JUnit** gồm 4 ca đăng ký/khởi tạo admin và bảo vệ thông tin đăng nhập, 4 ca duyệt/thu hồi/phân quyền và 5 ca tính cước. |
| `python scripts/check_all.py` | Bốn backend và bốn file H2 tạm. **61/61** kiểm tra nghiệp vụ và HTTP. |
| `python scripts/check_all.py --docker` | Bốn backend trong container và bốn database MySQL thử. **61/61** cho cùng các ca API, gồm tranh chấp giữ xe, duyệt đồng thời và dừng/mở lại Driver. [Kết quả MySQL](test-results-mysql.json) |
| `npm run build` và `python scripts/check_browser.py` | Frontend production và TypeScript build thành công. Ba phiên Chrome với H2 qua **39/39**. |
| `node tests/ui/check_ui.cjs` trên web Docker | Ba phiên Chrome với MySQL 8.4.13 trên volume hiện hữu qua **39/39**. |

Sáu đường dẫn quản trị đã trả đúng 401 khi thiếu JWT và 403 cho cả RIDER lẫn DRIVER, kể cả khi gọi qua proxy. Bốn lệnh duyệt đồng thời chỉ tạo một quyết định. Thu hồi tài xế rảnh đưa hồ sơ về OFFLINE, thu hồi khi đang có chuyến vẫn cho phép hoàn thành. Đã thử trạng thái tải, lỗi và thử lại ở tab quản trị, hiển thị 390 px, đổi phiên, giữ biên nhận khi phản hồi đặt xe về muộn và phục hồi khi ngắt đường đọc Payment. [API H2](test-results.json) · [Chrome H2](ui-test-results.json) · [Chrome MySQL](ui-test-results-mysql.json)

Trên bản Docker, tài xế mới lưu hồ sơ, admin xác nhận duyệt, tài xế chọn vị trí và bật sẵn sàng. Khách đăng ký, đăng nhập và đi trọn chuyến `3600d5b2-23d5-48cc-b3f5-0f289695cd79`, PTIT · Man Thiện → Landmark 81. Cước chốt và cước thanh toán đều là **103.680 đ cho 12,96 km**. Admin thấy kết quả lần 1 FAILED, lần 2 SUCCESS và cùng biên nhận tổng của chuyến. Truy vấn API quản trị và MySQL cũng trả đúng giá **22.000 đ** cho hai chuyến cũ.

### Đối chiếu nâng cấp MySQL

Trước khi thay image đã ghi dấu đối chiếu cho **11 tài khoản, 6 hồ sơ tài xế, 8 lượt giữ xe, 8 chuyến, 6 thanh toán và 8 lần thử**. Khi dựng lại image trên `ridecloud_mysql-data`, Hibernate thêm cột trạng thái với mặc định APPROVED cho hồ sơ đã tồn tại. Driver Service chuyển giá trị mặc định của cột sang PENDING cho hồ sơ tạo tiếp theo. Sau khi khởi động, cả sáu hồ sơ cũ đều APPROVED, từng bản ghi gốc đều khớp. Backfill giữ trống ngày duyệt vì chưa có quyết định thủ công trong quá khứ. [Hướng dẫn khởi động](../README.md)

Để tự đối chiếu trên máy có volume cũ, chọn một đường dẫn mới trong thư mục tạm rồi chạy từ thư mục dự án. Giữa hai lần lấy số liệu, tạm dừng các thao tác đặt xe hoặc sửa hồ sơ để kết quả phản ánh riêng việc nâng cấp.

```powershell
$snapshot = Join-Path $env:TEMP ("ridecloud-" + [guid]::NewGuid() + ".json")
python scripts/check_admin_upgrade.py capture $snapshot
docker compose up -d --build --wait --wait-timeout 600
python scripts/check_admin_upgrade.py verify $snapshot
```

Script chỉ đọc database và lưu ID cùng dấu băm của từng bản ghi. Có thể dùng cùng cách cho lần dừng/mở lại kế tiếp. Cấu hình cloud đã qua kiểm tra với `docker compose -f compose.yaml -f compose.cloud.yml config --quiet` và từ chối cấu hình thiếu `ADMIN_PASSWORD`. VM công khai, GPS thiết bị và nhà cung cấp thanh toán chưa được thử.

**Giữ dữ liệu sau restart.** Sau kịch bản ba cửa sổ, đã dừng toàn bộ sáu container bằng `docker compose stop --timeout 45` rồi mở lại có chờ healthcheck. Dấu SHA-256 của hai tệp đối chiếu trước và sau giống nhau. Bảy bảng giữ đủ 15 tài khoản, 7 hồ sơ xe, 11 lượt giữ xe, 11 chuyến, 7 thanh toán, 10 lần thử và 3 dòng nhật ký. API sau khi đăng nhập lại bằng khách và admin trả đúng hai lần thử, biên nhận `DEMO-5527BC553E8047F38FFBCE1EC5914232` và ba quyết định APPROVE → REJECT → APPROVE của hồ sơ thử. Bốn backend kết nối đúng bốn database của mình. Trang chủ trả HTTP 200 và sáu container đều healthy. [Số liệu đối chiếu](build-validation.json)

Ở lượt đầu trên H2, phép đối chiếu trạng thái tài xế sau khi dừng tiến trình Driver trên Windows bị lỗi. Runner local dùng `WRITE_DELAY=0` để H2 ghi ngay giao dịch đã commit. Bộ API chạy lại đã xác nhận quyết định thu hồi còn sau restart và tài xế trở về OFFLINE sau khi nhả chuyến.

## Mốc trước khi thêm admin · 03–04/12/2026

Các kết quả trong mục này thuộc commit `9378c67`. Các tệp JSON ở đầu trang thuộc bản quản trị.

| Phép kiểm | Môi trường | Kết quả |
|---|---|---|
| Maven `package` và `FareCalculatorTest` | JDK 21 | 5/5. Kiểm tra cước theo chiều dài hai đoạn, đổi chiều tuyến, chuyến ngắn và tọa độ sai. |
| `python scripts/check_all.py` | 4 JVM, 4 file H2 tạm | 47/47. Đăng ký rồi đăng nhập, chốt giá, phân quyền, xử lý đồng thời, lưu từng lần thanh toán và đọc lại sau khi khởi động lại. |
| `npm run build` rồi `python scripts/check_browser.py` | Next.js production, Chrome, H2 | 30/30. Hai tài khoản tự đăng ký trong hai cửa sổ. Có thử giao diện rộng 390 px, hủy chuyến, mất kết nối đọc Payment, đổi tài khoản và giữ biên nhận đang xem khi phản hồi đặt xe đến muộn. |

Tuyến PTIT · Man Thiện → Landmark 81 hiển thị 12,96 km × 8.000 đ/km = 103.680 đ. Khách thấy tài xế mô phỏng tới điểm đến, thất bại ở lần thanh toán đầu và nhận biên nhận ở lần thứ hai. Lỗi Leaflet khi đổi màn hình trong lúc bản đồ đang đổi mức thu phóng đã được sửa. Lần chạy H2 của phiên bản này ghi nhận 0 lỗi JavaScript. Xem kết quả cũ bằng `git show 9378c67:docs/ui-test-results.json`.

### Docker Compose và MySQL 8.4.13 · 04/12/2026

Hai cửa sổ Chrome đã qua **30/30 kiểm tra** với web tại `localhost:3000` và bốn backend trong Docker. Khi khách mở lịch sử trong lúc máy chủ đã tạo chuyến mới nhưng chưa trả lời, phiên bản trước có thể chuyển người dùng về chuyến mới. Bộ kiểm thử giữ lại phản hồi đặt xe để tái hiện lỗi. Sau khi sửa `frontend/app/page.tsx`, giao diện giữ nguyên biên nhận khách đang xem và cho quay về chuyến đang hoạt động.

Chuyến `79876e46-2097-4150-8c1d-33c986e3dcaf` có cước **103.680 đ**. Truy vấn trực tiếp MySQL và API đều trả đúng hai lần thử. Bên dưới là giờ Việt Nam.

| Lần | Thời điểm | Kết quả |
|---|---|---|
| 1 | 06:39:42, 04/12/2026 | `FAILED` |
| 2 | 06:39:45, 04/12/2026 | `SUCCESS`, biên nhận `DEMO-62BE15807EDD47FA8C330D67F8246426` |

Ở chuyến kiểm tra khác, bốn yêu cầu thất bại cùng khóa chỉ tạo một lần thử. Bốn yêu cầu thành công đến đồng thời sau đó đều nhận chung một biên nhận. Dù phía khách gửi số tiền 1 đồng, Payment vẫn ghi đúng cước đã chốt ở Ride. Danh sách kết nối MySQL cho thấy mỗi tài khoản ứng dụng đang dùng đúng database riêng của service tương ứng.

Khi dừng riêng container Payment, cửa sổ khách rộng 390 px báo **Chưa lấy được trạng thái thanh toán**, ẩn biên nhận và chặn gửi. API Ride trả 200, API Payment trả 503. Sau `docker compose stop --timeout 45` và `docker compose up -d --no-build --wait --wait-timeout 600`, cả sáu container đạt `healthy`. Cửa sổ đang mở hiển thị lại đúng biên nhận và hai dòng lịch sử. Kết quả đối chiếu API và SQL trước/sau trùng khớp trên cùng volume `ridecloud_mysql-data`. Hai biên nhận `DEMO-82CC73AC` và `DEMO-DF22CF35` giữ nguyên cước 22.000 đ mỗi chuyến. Xem mốc lịch sử bằng `git show 9378c67:docs/build-validation.json`.

## Các lần kiểm thử trước khi đổi biểu cước và luồng đăng ký

Phần dưới ghi kết quả của các phiên bản trước. Hai biên nhận 22.000 đ dùng để đối chiếu dữ liệu lịch sử. Kết quả API và giao diện trước khi đổi cước có trong commit `f68ea7b656f2`.

### Backend và H2

- Ở phiên bản này, Maven đóng gói đủ bốn backend bằng JDK 21. Cả 4 kiểm thử JUnit của `FareCalculatorTest` đều qua.
- `python scripts/check_all.py` chạy bốn JVM trên bốn database H2 tạm. **40/40 kiểm tra qua**, bao gồm phân quyền khách/tài xế, dữ liệu đầu vào, cước do máy chủ tính, vị trí và giữ chỗ khi hai khách cùng đặt. Có kiểm tra gửi lại cùng thao tác nhận/bắt đầu/hoàn thành và đối chiếu thời điểm của từng bước.
- Bộ kiểm thử đã dừng Driver khi Ride hoàn thành chuyến và xác nhận tài xế tự được trả về trạng thái sẵn sàng khi Driver chạy lại. Các trường hợp thanh toán thất bại, gửi lại, bốn yêu cầu đồng thời và đọc lại biên nhận sau khi khởi động lại cả bốn JVM đều qua.
- Trên máy Windows này có lần cả bốn JVM chưa sẵn sàng sau 120 giây. Runner hiện chờ tối đa 300 giây, tiếp tục ngay khi các service sẵn sàng và chỉ ra service cần kiểm tra nếu hết giờ.

### Giao diện trên H2

Hai phiên Chrome riêng đã đi qua đặt xe, nhận, bắt đầu, di chuyển, hoàn thành, thanh toán thất bại rồi thành công và xem lịch sử. **24/24 kiểm tra qua** với Next.js production và bốn backend H2 tạm. Chrome dùng khung nhìn 1440 × 1000 và 390 × 844.

- Playwright giữ phản hồi Payment để kiểm tra lúc đang tải, ngắt đường đọc ở cửa sổ khách sau `UNPAID` và sau `SUCCESS`, rồi cho phép kết nối lại. Giao diện báo **Chưa lấy được trạng thái thanh toán**, ẩn biên nhận cũ và chặn gửi. Nút **Thử lại** khôi phục đúng kết quả cho chuyến đang mở.
- Đổi từ chuyến đã trả sang chuyến chưa trả và đổi tài khoản khi yêu cầu cũ chưa xong đều cho kết quả đúng. Đăng xuất lúc tài xế đang mô phỏng đã dừng gửi vị trí và dừng các yêu cầu cập nhật của phiên đó.
- Kiểm thử đã cấp quyền Geolocation cho Chrome và cấp tọa độ thử vào trình duyệt. Driver ghi nguồn `GPS`, khách đọc đúng tọa độ qua Ride. Nút mô phỏng cũng cập nhật vị trí qua Driver. Độ chính xác của GPS trên điện thoại thật vẫn cần kiểm tra bằng thiết bị.

### Docker và MySQL

Đã build lại image Ride Service và frontend, dùng MySQL **8.4.13** cùng volume `ridecloud_mysql-data`. Đã kiểm tra thực tế chuyến `2322cffd-37f0-4a98-a8c6-0cd656a16644` của `khach` và `taixe1` qua API của web. Gửi lại lệnh đặt với cùng khóa trả đúng mã chuyến. Hệ thống từ chối khách tự nhận chuyến, thanh toán quá sớm và tài xế trả thay khách. Lệnh nhận/bắt đầu/hoàn thành gửi lại giữ nguyên các mốc thời gian. Khách đọc được tọa độ do tài xế cập nhật.

Thanh toán đi từ `UNPAID` qua `FAILED` đến `SUCCESS`. Gửi lại cùng yêu cầu thất bại giữ số lần thử ở 1. Bốn yêu cầu thành công đồng thời trả cùng một mã giao dịch. Truy vấn trực tiếp MySQL ghi nhận chuyến `COMPLETED`, số tiền **22.000 đ**, tổng cộng **2 lần thử**, biên nhận **`DEMO-82CC73AC`**. Mỗi tài khoản `user_app`, `ride_app`, `driver_app` và `payment_app` có 5 kết nối vào database riêng tại thời điểm kiểm tra.

Một lần khởi động sau khi Docker Desktop mở lại mất hơn 5 phút. Log Payment ghi tiến trình chạy khoảng 322 giây mới mở cổng. Healthcheck cũ (`start_period: 90s`) đã báo backend lỗi trước đó, nên Compose dừng chờ và chưa mở frontend. Trong `compose.yaml`, thời gian khởi động ban đầu của bốn backend hiện là 5 phút. Sau mốc này, Docker tiếp tục các lượt kiểm tra theo `retries`. Frontend vẫn phải đợi kết quả `UP` của cả bốn backend. Lệnh trong README chờ tối đa 600 giây.

Đã chạy `docker compose stop --timeout 60` rồi `docker compose up -d --no-build --wait --wait-timeout 600` với cấu hình mới. Lúc 14:55–14:57 ngày 03/12 (giờ Việt Nam), cả sáu container có mốc khởi động mới và đều đạt `healthy` với `RestartCount=0`. MySQL dùng lại `ridecloud_mysql-data`. Sau khi đăng nhập lại, API lịch sử và thanh toán vẫn trả đúng hai biên nhận `DEMO-82CC73AC` và `DEMO-DF22CF35` của hai chuyến đã lưu. Truy vấn trực tiếp bảng chuyến và thanh toán xác nhận lại cước, số lần thử và biên nhận của chuyến mới.

**Ngắt Payment thật trên bản Docker.** Chrome đã mở chuyến có biên nhận `DEMO-82CC73AC` từ lịch sử. Sau `docker compose stop --timeout 30 payment-service`, API Payment trả HTTP 503 và API Ride vẫn trả HTTP 200 với chuyến `COMPLETED`. Trên khung nhìn rộng 390 px, web báo **Chưa lấy được trạng thái thanh toán**, ẩn biên nhận cũ, ẩn nút trả tiền và cho bấm **Thử lại**. Sau `docker compose up -d --no-build --no-deps --wait --wait-timeout 300 payment-service`, chính cửa sổ đang mở đã hiện lại đúng biên nhận. Cả lúc xem biên nhận và lúc mất kết nối, trang đều vừa chiều ngang 390 px.

### Phạm vi cloud và dữ liệu

`docker compose -f compose.yaml -f compose.cloud.yml config --quiet` thành công với tên miền thử. Bước này kiểm tra cấu hình cho VM và HTTPS. Để thử trên Google Cloud hoặc Azure cần tài khoản dự án, quyết định tạo tài nguyên và phạm vi truy cập. Bốn tệp H2 đang dùng cho demo local có cùng mã SHA-256 trước và sau đợt kiểm thử.

## Mốc kiểm thử trước khi sửa giao diện (02/12/2026)

| Nhóm kiểm tra | Qua | Lỗi |
|---|---:|---:|
| JUnit tính cước | 4 | 0 |
| Tích hợp HTTP / bốn backend | 35 | 0 |
| Giao diện trình duyệt | 17 | 0 |

Frontend production build và TypeScript cũng thành công ở mốc này.

## Những gì đã kiểm tra

- Maven build bốn ứng dụng Spring Boot và thư viện common; JUnit kiểm tra công thức tính cước và đầu vào biên.
- `scripts/check_all.py` chạy **bốn JVM thật**, bốn database H2 riêng có lưu file, giao tiếp HTTP. Có kiểm tra phân quyền, request trùng, hai khách giữ một tài xế, thứ tự trạng thái, cập nhật tọa độ, Payment, ngắt/khởi động Driver và khởi động lại cả hệ thống để kiểm tra dữ liệu.
- `npm run build` cho frontend: biên dịch và kiểm tra TypeScript.
- `scripts/check_browser.py`: mở trình duyệt tự động, hai phiên khách/tài xế, dùng backend thật và Next.js production build. Xem từng assertion và kết quả trong `ui-test-results.json`.
- Đọc cấu hình Docker/Compose và kiểm tra cú pháp YAML/shell. Việc này **không thay thế** chạy container thực tế.

Ảnh `screenshots/` chụp từ kiểm thử local với tài khoản demo. Không dùng các ảnh này để chứng minh nhóm đã deploy cloud.

## Giới hạn kiểm chứng

- Triển khai VM và URL Google Cloud/Azure thuộc tài khoản nhóm.
- Cổng thanh toán ngân hàng thực, hoàn tiền, webhook; chưa được tích hợp.
- Vị trí từ thiết bị GPS vật lý ngoài đường. Giao diện hiện tại dùng tọa độ mô phỏng.
- Kiểm thử tải production, nhiều replica, lỗi đồng thời nhiều dịch vụ, an ninh chuyên sâu.

Các kiểm tra `check_all.py` dùng H2. Các kiểm tra Docker bên dưới chạy trên MySQL và có kết quả riêng.

## Kiểm thử Docker Compose và MySQL trên Windows

Phần này lưu các lệnh và kết quả gốc ngày 02/12, bao gồm mốc chờ 300 giây đã dùng hôm đó. Để chạy phiên bản hiện tại, dùng lệnh chờ 600 giây trong [README](../README.md).

Lần chạy ngày **02/12/2026** dùng Docker Desktop 4.94.0, Linux Engine 29.8.2, Docker Compose 5.5.1 và MySQL 8.4.13. Docker build thành công bốn image backend và một image frontend. Cả sáu container, gồm frontend và MySQL, báo `healthy`. Web trả HTTP 200 tại [http://localhost:3000](http://localhost:3000).

### 1. Kiểm tra công cụ, build và khởi động

Mở PowerShell trong thư mục `RideCloud_Nhom8`. Dùng `docker desktop start --detach` nếu Docker Desktop đang tắt. Context `desktop-linux` trỏ tới Linux Engine của Docker Desktop. [Lệnh khởi động Docker Desktop](https://docs.docker.com/reference/cli/docker/desktop/start/)

```powershell
docker desktop status
docker desktop start --detach
docker --version
docker compose version
docker --context desktop-linux version --format '{{.Server.Os}} {{.Server.Version}}'
python scripts/setup_env.py
docker --context desktop-linux compose config --quiet
docker --context desktop-linux compose --progress plain --parallel 1 build
docker --context desktop-linux compose up -d --no-build --wait --wait-timeout 300 mysql user-service driver-service ride-service payment-service
```

`setup_env.py` tạo `.env` ở lần đầu và dùng lại file ở các lần sau. `config --quiet` kiểm tra cú pháp và cấu hình ở chế độ im lặng. Dockerfile backend dùng Maven và JDK 21 để build JAR, rồi dùng JRE 21 để chạy. Dockerfile frontend dùng Node.js 22 để build và chạy Next.js. MySQL dùng image `mysql:8.4`. `--wait` đợi các container sẵn sàng. [Các tùy chọn của `docker compose up`](https://docs.docker.com/reference/cli/docker/compose/up/)

Khi bốn backend Docker sẵn sàng, dừng phiên chạy local bằng `Ctrl+C` nếu phiên đó đang giữ cổng 3000. Sau đó bật frontend và kiểm tra trạng thái.

```powershell
docker --context desktop-linux compose up -d --wait --wait-timeout 300
docker --context desktop-linux compose ps
Invoke-RestMethod http://localhost:3000/api/system/health
```

Frontend dùng cổng 3000 trên Windows. Bốn backend và MySQL giao tiếp trong mạng `ridecloud_app`. Log build của lần này nằm ở `data/logs/docker-build-20261202-172859.log`.

### 2. Lỗi khởi động và cách sửa

Ở lần chạy đầu, User và Payment Service báo `Communications link failure`. MySQL đang dùng máy chủ tạm qua Unix socket để chạy `docker/mysql/01-init.sh`. Healthcheck cũ báo MySQL sẵn sàng trong lúc cổng TCP 3306 còn đóng. [Mã khởi tạo image MySQL 8.4](https://github.com/docker-library/mysql/blob/master/8.4/docker-entrypoint.sh)

Đã sửa healthcheck trong `compose.yaml` để xác thực và chạy `SELECT 1` qua TCP ở `127.0.0.1:3306`. Khi truy vấn thành công, điều kiện `service_healthy` cho phép backend khởi động. Sau khi áp dụng cấu hình, container MySQL được tạo lại với volume `ridecloud_mysql-data` đang có. Kiểm thử riêng với MySQL mới trên vùng lưu tạm đã cho thấy Payment Service đạt `healthy` ngay lần khởi động đầu.

### 3. Xác nhận kết nối vào đúng database

Đã đọc các kết nối đang mở qua `performance_schema.threads` trong MySQL và đối chiếu với quyền trong `mysql.db`.

| Backend | Tài khoản MySQL | Database | Kết nối đang mở | Bảng kiểm tra |
|---|---|---|---:|---|
| User Service | `user_app` | `ridecloud_user` | 5 | `accounts` |
| Driver Service | `driver_app` | `ridecloud_driver` | 5 | `drivers`, `reservations` |
| Ride Service | `ride_app` | `ridecloud_ride` | 5 | `rides` |
| Payment Service | `payment_app` | `ridecloud_payment` | 5 | `payments` |

Có thể kiểm tra lại các kết nối bằng lệnh sau. Mật khẩu được lấy từ biến môi trường bên trong container MySQL.

```powershell
@'
SELECT PROCESSLIST_USER, PROCESSLIST_DB, COUNT(*) AS connections
FROM performance_schema.threads
WHERE PROCESSLIST_USER IN ('user_app','driver_app','ride_app','payment_app')
  AND PROCESSLIST_DB IS NOT NULL
GROUP BY PROCESSLIST_USER, PROCESSLIST_DB
ORDER BY PROCESSLIST_USER;
'@ | docker --context desktop-linux compose exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql --protocol=socket --user=root --batch'
```

### 4. Kết quả demo và giữ dữ liệu sau restart

Đã chạy các API mà web sử dụng cho chuyến **Chợ Bến Thành → Nhà thờ Đức Bà**. Khách `khach` đặt chuyến và `taixe1` được phân công. Luồng đi từ `ASSIGNED` qua `ACCEPTED` và `IN_PROGRESS` đến `COMPLETED`. Đã kiểm tra vị trí giả lập của tài xế và thanh toán mô phỏng thành công.

| Trường | Trước và sau khi restart |
|---|---|
| ID chuyến | `3b3e6917-072f-4236-a1a1-70502ac989ae` |
| Trạng thái chuyến | `COMPLETED` |
| Trạng thái thanh toán | `SUCCESS` |
| Cước | 22.000 đ |
| Biên nhận | `DEMO-DF22CF35` |

Đã restart cả sáu container bằng `docker compose restart --timeout 30`, chờ hệ thống sẵn sàng rồi đọc lại lịch sử và thanh toán qua web. Các bản ghi trong `ridecloud_ride.rides` và `ridecloud_payment.payments` khớp trước và sau restart. MySQL vẫn dùng volume `ridecloud_mysql-data` tại `/var/lib/mysql`. Bốn file H2 trong `data/` giữ nguyên giá trị SHA-256 từ lúc dừng phiên local đến hết lần kiểm tra Docker. [Cách Docker giữ dữ liệu trong volume](https://docs.docker.com/engine/storage/volumes/)

Khi restart đồng loạt, log ghi các backend khởi động trước lúc MySQL mở cổng và phải tự khởi động lại. Ở lần thử tiếp theo, cặp lệnh `stop` và `up` dưới đây đã khởi động MySQL trước. Log ghi MySQL sẵn sàng qua TCP lúc 18:11:36 và các backend bắt đầu từ 18:11:40 (giờ Việt Nam). Cả sáu container đạt `healthy` với `RestartCount` bằng 0, và phép đối chiếu qua API lẫn MySQL vẫn cho cùng chuyến, cước và biên nhận.

```powershell
docker --context desktop-linux compose stop --timeout 30
docker --context desktop-linux compose up -d --no-build --wait --wait-timeout 300
docker --context desktop-linux compose ps
```

Mở web, đăng nhập bằng tài khoản mẫu `khach` và vào **Chuyến của tôi** để xem chuyến thử của phiên bản cũ. Màn hình **Hệ thống demo** hiển thị trạng thái của bốn backend.

## Chạy lại backend test

Tại thư mục gốc, sau khi cài JDK 21/Python:

```powershell
python scripts/check_all.py --build
```

Script dùng cổng 18081–18084, database tạm, tự khởi động/dừng các service. Chỉ khi mọi assertion đều qua mới ghi file JSON thành công. Nếu kiểm tra lỗi, terminal trả mã lỗi; không lấy JSON của lần cũ làm kết quả lần mới.

Để chạy cùng các ca API trên Docker/MySQL, build image theo README rồi chạy lệnh sau khi các cổng 18081–18084 còn trống.

```powershell
python scripts/check_all.py --docker
```

Bộ test tạo project Compose tên riêng, cấp thông tin đăng nhập ngẫu nhiên và dùng MySQL trong RAM. Bốn backend được khởi động lại trong lúc MySQL thử vẫn chạy. Container thử và mạng thử được dọn cuối lượt. Tệp kết quả là `docs/test-results-mysql.json`. Bản demo giữ dữ liệu riêng ở `ridecloud_mysql-data`.

Có thể chạy riêng JUnit bằng Maven trong thư mục backend:

```powershell
.\mvnw.cmd test
```

Linux/macOS: `./mvnw test`.

## Chạy lại UI test

Cần JAR đã build, Node, Python và trình duyệt Playwright. Đây là bộ test tùy chọn, không phải điều kiện sử dụng ứng dụng:

```powershell
cd frontend
npm ci
npm run build
cd ../tests/ui
npm ci
npx playwright install chromium
cd ../..
python scripts/check_browser.py
```

Script dùng cổng 28081–28084 và 3300, tạo database tạm, tự đóng sau kiểm thử. Ghi ảnh và JSON tại docs. Nếu trình duyệt tự động không tải được do mạng, vẫn có thể chạy demo thủ công bằng runner local; chưa chạy được test thì không ghi là test đã qua trên máy nhóm.

Trên máy Windows đã cài Chrome, có thể dùng Chrome hiện có sau khi cài các gói trong `tests/ui` và build frontend. Phiên kiểm thử dùng hồ sơ trình duyệt tạm.

```powershell
$env:BROWSER_EXECUTABLE = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
python scripts/check_browser.py
```

### Chạy cùng kịch bản giao diện trên Docker/MySQL

Mở Docker theo README, cài gói trong `tests/ui` như phần trên rồi chạy tại thư mục gốc. Bộ kiểm thử đăng ký tài khoản hư cấu mới, tạo các chuyến thử và giữ chúng trong MySQL. Thư mục kết quả tách riêng để có thể so sánh với H2.

```powershell
$env:TEST_URL = "http://127.0.0.1:3000"
$env:TEST_ADMIN_USERNAME = Read-Host "Tên đăng nhập admin của bản Docker"
$env:TEST_ADMIN_PASSWORD = [Net.NetworkCredential]::new("", (Read-Host "Mật khẩu admin" -AsSecureString)).Password
$env:TEST_ARTIFACT_DIR = Join-Path $env:TEMP "ridecloud-ui-mysql"
$env:BROWSER_EXECUTABLE = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
node tests/ui/check_ui.cjs
$env:TEST_URL = $null
$env:TEST_ARTIFACT_DIR = $null
$env:TEST_ADMIN_USERNAME = $null
$env:TEST_ADMIN_PASSWORD = $null
```

Để tự kiểm tra lưu dữ liệu, ghi lại cước, các lần thử và mã biên nhận trong **Chuyến của tôi → Chi tiết** của chuyến vừa thanh toán. Chạy hai lệnh dưới đây rồi mở lại đúng chuyến của cùng tài khoản.

```powershell
docker compose stop --timeout 45
docker compose up -d --no-build --wait --wait-timeout 600
```

## Kiểm tra thủ công trước khi nộp

| Thao tác | Kết quả mong đợi |
|---|---|
| Đăng ký khách/tài xế mới | Role đúng, tài xế khai xe và chờ admin duyệt mới bật được sẵn sàng |
| Hai điểm trùng nhau | Không tạo báo giá/không cho đặt |
| Không có tài xế rảnh gần đó | Thông báo rõ, khách có thể đặt lại |
| Nhận → bắt đầu → hoàn thành | Trạng thái đúng ở cả khách và tài xế |
| Khách khác gọi API một chuyến | 403, không được đọc/sửa chuyến |
| Hoàn thành rồi thanh toán | Nhận đúng giá server và biên nhận DEMO |
| Bấm thanh toán lại | Không phát sinh giao dịch thành công thứ hai |
| Ngắt Driver khi hoàn thành | Cờ releasePending được giữ và tự đồng bộ khi phục hồi |
| Restart app/container | Lịch sử còn lưu nếu chưa xóa file DB/volume |
| Vị trí mô phỏng | Tài xế chọn điểm đứng và chạy lộ trình, khách thấy xe di chuyển tới điểm đến. Trình duyệt không cần quyền vị trí |

## Ghi chú môi trường tự động

Trình duyệt của máy tạo gói sử dụng HTTPS proxy của môi trường để tải ảnh OpenStreetMap. Tùy chọn bỏ xác minh chứng chỉ được bật **chỉ ở browser kiểm thử này** vì chứng chỉ proxy không nằm trong kho chứng chỉ của Chrome headless. Hai biến `TEST_USE_PROXY` và `TEST_IGNORE_HTTPS_ERRORS` mặc định tắt khi chạy bộ test bình thường. Ứng dụng, Dockerfile và cấu hình HTTPS triển khai không tắt kiểm tra chứng chỉ. API local trong các kiểm thử này dùng HTTP loopback.

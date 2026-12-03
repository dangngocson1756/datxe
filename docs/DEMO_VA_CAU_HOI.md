# Kịch bản demo và tự luyện báo cáo

## Kịch bản 6–8 phút

**Chuẩn bị:** chạy hệ thống trước giờ báo cáo; mở khách và tài xế ở hai cửa sổ riêng. Với dữ liệu mới, Bến Thành → Nhà thờ Đức Bà thường được phân `taixe1`; nếu dùng dữ liệu cũ, nhìn đúng tài xế trên màn hình khách rồi đăng nhập tài khoản tương ứng. Dữ liệu demo không chứa người dùng thật.

| Thời gian dự kiến | Thao tác | Nội dung giải thích |
|---|---|---|
| 0:00–0:45 | Mở sơ đồ kiến trúc | Bốn microservice, dữ liệu riêng, giao tiếp REST, frontend làm proxy |
| 0:45–1:15 | Đăng nhập khách | User Service xác thực, cấp JWT; frontend gửi token khi gọi API |
| 1:15–2:00 | Chọn hai điểm, mở cách tính giá | Ride tính Haversine × 1,25, thời gian ước tính, giá ở server |
| 2:00–2:45 | Bấm đặt xe | Ride gọi Driver giữ tài xế gần nhất còn sẵn sàng |
| 2:45–3:45 | Cửa sổ tài xế nhận và bắt đầu | Backend kiểm tra đúng tài xế và thứ tự trạng thái |
| 3:45–4:30 | Chạy lộ trình giả lập | DEMO gửi tọa độ thật qua API; giá trị là mô phỏng, khách polling mỗi 3 giây |
| 4:30–5:15 | Hoàn thành, thử thanh toán thất bại | Payment kiểm tra chuyến đã hoàn thành và lấy giá từ Ride |
| 5:15–5:45 | Thử lại thành công | Có biên nhận DEMO, một payment/chuyến, không chuyển tiền thật |
| 5:45–6:30 | Xem lịch sử và 4 service | Dữ liệu được lưu; health cho biết từng backend còn phản hồi |
| 6:30–8:00 | Nếu đã lên VM: mở console/terminal | Cho xem `docker compose ps`, log, URL/SSH tunnel và volume dữ liệu |

Chỉ trình bày mục cloud khi nhóm đã làm thật. Ảnh trong gói `screenshots/` là từ kiểm thử local, không phải minh chứng VM Google Cloud/Azure.

## Demo lỗi có kiểm soát — sau khi luồng chính đã chạy tốt

Dùng Compose: khi một chuyến đang IN_PROGRESS, `docker compose stop driver-service`. Cửa sổ tài xế vẫn có thể yêu cầu hoàn thành vì nút gọi Ride Service. Khách sẽ thấy chuyến kết thúc và thông báo chờ đồng bộ. Sau đó `docker compose start driver-service`, đợi health và tác vụ thử lại; cờ đồng bộ biến mất, tài xế trở lại AVAILABLE.

Đây là tình huống đã kiểm tra tự động với tiến trình Java local; nhóm cần tự diễn tập trên Compose trước khi biểu diễn với thầy. Đừng tắt cả VM hoặc MySQL trong demo này.

## Câu hỏi và cách trả lời dựa trên code

| Thầy hỏi | Ý chính để trả lời |
|---|---|
| Vì sao chia đúng bốn service? | Chia theo nghiệp vụ đề giao: tài khoản, chuyến, tài xế, thanh toán. Mỗi phần có dữ liệu và vòng đời riêng. |
| Khác gì backend monolith có bốn package? | Bốn Spring Boot app/JAR chạy riêng, cổng riêng; cần HTTP khi gọi nhau và có thể lỗi mạng. Bốn package trong một JVM chưa đủ. |
| Đây có phải sản phẩm tương đương Grab? | Là demo học tập: bốn nghiệp vụ chính; chưa có bản đồ dẫn đường, thanh toán thật, đối soát, điều phối quy mô lớn. |
| Có phải database riêng không? | Local: bốn file H2. Docker: bốn database và tài khoản riêng trên một MySQL instance. Không query chéo database. |
| Vì sao dùng cả H2 và MySQL? | H2 giúp chạy/test nhanh không cần cài DB. MySQL dành cho Compose/VM. Cần kiểm tra thêm trên MySQL vì hành vi DB có thể khác. |
| API Gateway ở đâu? | Next.js route proxy chuyển `/api/users`, `/api/rides`, `/api/drivers`, `/api/payments`. Đây là gateway nhẹ, không dùng Spring Cloud Gateway. |
| JWT chứa mật khẩu không? | Không. Có ID, tên, role và thời hạn. JWT được ký, không được mã hóa; không nhét bí mật vào payload. |
| Hai khách giành một tài xế thì sao? | Driver khóa bản ghi trong transaction rồi kiểm tra lại trạng thái. Một người giữ được, người còn lại tìm xe khác hoặc nhận lỗi. |
| Bấm đặt nhiều lần thì sao? | Cùng Idempotency-Key trả chuyến cũ; unique activeRider ngăn tạo hai chuyến đang hoạt động cho một khách. |
| Đặt giá 1 đồng trong request có được không? | Không. Ride tính giá; Payment lấy giá đã lưu từ Ride. Frontend không quyết định giá. |
| Tiền dựa trên quãng đường nào? | Khoảng cách Haversine nhân 1,25; đây là ước tính, không phải đường bộ chính xác. |
| Vị trí xe có thật không? | Nút GPS lấy tọa độ do trình duyệt cung cấp; demo mặc định và chạy lộ trình dùng tọa độ mô phỏng, có nhãn. |
| Có realtime không? | Cập nhật gần thời gian thực bằng polling 3 giây; chưa có WebSocket. GPS thực là thao tác lấy một lần, chưa theo dõi nền. |
| Vì sao Driver tắt mà vẫn hoàn thành chuyến được? | Ride lưu kết thúc và cờ releasePending trước, sau đó thử nhả xe. Không gọi được thì tác vụ định kỳ thử lại. |
| Dùng distributed transaction chưa? | Không. Có transaction cục bộ và bù trừ đơn giản. Không dùng 2PC hay framework Saga. |
| Vì sao không Kafka/Kubernetes? | Đề được cung cấp chưa yêu cầu. Phạm vi một tuần ưu tiên bốn service đúng và demo được; có thể bổ sung khi thầy yêu cầu rõ. |
| Cloud khác chạy laptop chỗ nào? | Ứng dụng chạy trên VM được cấp bởi cloud, dùng networking, storage và cơ chế quản lý tài nguyên của cloud. Phải có bằng chứng đã deploy thật. |
| Docker Compose có auto-scale không? | Bản hiện tại không cấu hình auto-scale. Một VM và một instance mỗi service. |
| Tắt rồi bật có mất dữ liệu không? | Local giữ file H2 ở data; Compose giữ volume MySQL. Xóa các vùng dữ liệu đó mới mất. |
| Payment tắt ảnh hưởng gì? | Các thao tác không gọi Payment có thể tiếp tục; thao tác thanh toán thất bại/chưa khả dụng. Không nên nói mọi service hoàn toàn không phụ thuộc nhau. |
| Logout có vô hiệu token bị đánh cắp không? | Chưa. Logout xóa ở trình duyệt, token vẫn có hiệu lực đến hết 2 giờ. |
| Có thanh toán ngân hàng chưa? | Chưa, chỉ mô phỏng kết quả và lưu giao dịch. Muốn thật cần sandbox nhà cung cấp, xác thực callback/webhook và xử lý đối soát. |

## Gợi ý chia phần cho ba người

| Người phụ trách | Phần cần tự chạy và giải thích |
|---|---|
| Người 1 | Kiến trúc, Ride Service, tính phí, luồng đặt/chuyển trạng thái |
| Người 2 | Frontend, User Service, đăng nhập, bản đồ và luồng API từ trình duyệt |
| Người 3 | Driver + Payment, giữ/nhả xe, chống trùng, Docker/cloud và log |

Đây là gợi ý học và phân công từ hiện tại. Báo cáo đóng góp cần ghi đúng những việc từng thành viên đã thực sự làm, chỉnh sửa, kiểm thử và hiểu; không gán lịch sử đóng góp giả.

## Lịch một tuần để tự chạy, hiểu và hoàn thiện bài

1. Ngày 1: cài công cụ, chạy local, mỗi người demo một chuyến.
2. Ngày 2: đọc API, vẽ lại luồng booking, tự sửa một thông báo/giá thử và build lại.
3. Ngày 3: đọc Driver/Payment; chạy kiểm thử, diễn tập lỗi và xem log.
4. Ngày 4: chạy Compose/MySQL, xác minh dữ liệu còn sau restart.
5. Ngày 5: triển khai VM Google Cloud/Azure, kiểm tra truy cập, bổ sung ảnh thật.
6. Ngày 6: viết báo cáo và slide dựa đúng hiện trạng; xác nhận với thầy về mô phỏng nếu chưa rõ.
7. Ngày 7: tập demo, hỏi đáp chéo, giữ bản source và video dự phòng.

Thời gian là kế hoạch dự kiến, không bảo đảm mọi quota/cấu hình cloud hoàn tất đúng ngày. Ưu tiên có một luồng demo ổn định trước khi thêm tính năng.

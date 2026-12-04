# Kịch bản demo và tự luyện báo cáo

## Kịch bản 6–8 phút

Mở ba phiên trình duyệt riêng cho khách, tài xế và admin. User Service khởi tạo tài khoản quản trị từ `ADMIN_USERNAME` và `ADMIN_PASSWORD`. Đăng ký khách và tài xế bằng dữ liệu mẫu. Tài xế lưu xe và biển số, thấy **Hồ sơ đang chờ admin duyệt**. Dùng username và biển số để chọn đúng hồ sơ khi demo. [Hướng dẫn cấu hình](../README.md)

| Thời gian dự kiến | Thao tác | Nội dung giải thích |
|---|---|---|
| 0:00–0:45 | Tài xế đăng ký, đăng nhập, khai hồ sơ xe | Hồ sơ chờ duyệt. Nút sẵn sàng đang khóa |
| 0:45–1:15 | Admin đăng nhập, chọn hồ sơ, bấm Duyệt rồi Xác nhận duyệt | Driver ghi quyết định và nhật ký trong một giao dịch. Tài xế chọn PTIT · Man Thiện rồi bật sẵn sàng |
| 1:15–2:00 | Khách đăng ký, đăng nhập, chọn PTIT · Man Thiện → Landmark 81 | Mở cách tính giá: 2 km đầu 15.000 đ + 10,96 km × 8.000 đ/km = 102.680 đ (tổng 12,96 km) |
| 2:00–2:45 | Bấm đặt xe | Ride gọi Driver giữ tài xế gần nhất còn sẵn sàng |
| 2:45–3:45 | Cửa sổ tài xế nhận và bắt đầu | Backend kiểm tra đúng tài xế và thứ tự trạng thái |
| 3:45–4:30 | Chạy lộ trình giả lập | Driver Service lưu tọa độ mô phỏng. Cửa sổ khách đọc vị trí qua API khoảng 3 giây một lần |
| 4:30–5:15 | Hoàn thành, thử thanh toán thất bại | Payment kiểm tra chuyến đã hoàn thành và lấy giá từ Ride |
| 5:15–5:45 | Thử lại thành công | Có biên nhận DEMO, một payment/chuyến, không chuyển tiền thật |
| 5:45–6:30 | Khách xem lịch sử. Admin mở Chuyến đi và Thanh toán | Đối chiếu cước, hai lần thử, cùng mã chuyến và biên nhận |
| 6:30–8:00 | Admin mở Nhật ký. Kiểm tra lại lịch sử sau khi restart | Quyết định duyệt có người thực hiện và thời điểm, dữ liệu lưu trên volume |

Chỉ trình bày mục cloud khi nhóm đã làm thật. Ảnh trong gói `screenshots/` là từ kiểm thử local, không phải minh chứng VM Google Cloud/Azure.

## Demo lỗi có kiểm soát — sau khi luồng chính đã chạy tốt

Khi một chuyến đang IN_PROGRESS, có thể chọn **Đã duyệt → Thu hồi**, nhập lý do và xác nhận. Tài xế thấy lý do, vẫn tiếp tục chuyến và về OFFLINE khi hoàn thành. Admin có thể lọc **Đã từ chối** để duyệt lại. Tài xế bật sẵn sàng khi muốn nhận chuyến mới.

Để minh họa gián đoạn Driver, dùng `docker compose stop driver-service` khi một chuyến đang IN_PROGRESS. Ride vẫn ghi hoàn thành và chờ đồng bộ. Sau `docker compose start driver-service`, tác vụ thử lại nhả xe. Tài xế đã duyệt trở về AVAILABLE, tài xế đã bị thu hồi về OFFLINE.

Ca ngắt Driver, hoàn thành chuyến và nhả xe sau phục hồi đã qua trong bộ API trên H2 và Docker/MySQL. Kịch bản ba phiên Chrome đã qua 39/39 ở từng môi trường. [Kết quả kiểm thử](KIEM_THU.md)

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
| Tiền dựa trên quãng đường nào? | Số km của lộ trình mô phỏng đang vẽ, làm tròn đến 0,01 km. Áp dụng giá mở cửa 15.000 đ cho 2 km đầu và 8.000 đ/km cho phần còn lại (chuyến ≤ 2 km trả tối thiểu 15.000 đ). |
| Vị trí xe lấy từ đâu? | Tài xế chọn điểm và chạy mô phỏng. Driver ghi tọa độ và thời điểm, khách đọc lại khi chuyến đang hoạt động. |
| Vị trí cập nhật thế nào? | Giao diện đọc API khoảng 3 giây một lần trong lúc theo dõi chuyến. |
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

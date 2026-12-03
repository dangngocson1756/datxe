# Triển khai RideCloud trên Google Cloud hoặc Azure

Nhóm đã chạy Docker Compose và MySQL trên Windows. **Bước tạo VM và xác minh URL cloud đang chờ quyết định triển khai của nhóm.**

Đường triển khai gọn cho môn học: **một VM Ubuntu → Docker Compose → bốn backend + frontend + MySQL**. Khi có domain, thêm Caddy để dùng HTTPS. Mỗi backend ở container riêng nhưng cùng một VM, chưa có tính sẵn sàng cao khi host ngừng.

## 1. Chọn VM

Gợi ý để bắt đầu thử: Ubuntu 24.04 LTS x86_64, khoảng **2 vCPU / 8 GB RAM / 30 GB disk**. Đây là cấu hình dự kiến cho demo và build, chưa phải kết quả benchmark; chọn theo quota và ngân sách tài khoản. Không cần GPU. Build các image tuần tự để giảm bộ nhớ đỉnh.

Xem giá ước tính tại màn hình tạo VM của tài khoản trước khi tạo. Không mặc định có miễn phí; VM, ổ đĩa và IP có thể phát sinh phí theo tài khoản/vùng. Tạo budget/cảnh báo theo hạn mức nhóm được phép dùng và kiểm tra tài nguyên còn lại sau buổi demo.

### Google Cloud

1. Vào project của nhóm, kiểm tra billing/quota và Compute Engine API.
2. Mở **Compute Engine → VM instances → Create instance**. Chọn vùng, cấu hình máy, hệ điều hành Ubuntu và ổ đĩa phù hợp.
3. Dùng SSH trong Console hoặc SSH từ máy cá nhân. Quyền truy cập do IAM/OS Login/SSH của project quản lý.
4. Ban đầu giữ web trên loopback và dùng SSH tunnel để thử. Khi thật sự cần URL công khai, chỉ mở cổng 80/443 cho VM phục vụ web; giới hạn SSH theo phương án quản trị của nhóm. Không mở 3306 hoặc 8081–8084 ra Internet.

Nguồn thao tác chính thức: [Create and start a Compute Engine instance](https://cloud.google.com/compute/docs/instances/create-start-instance).

### Azure

1. Chọn subscription và tạo resource group riêng cho bài.
2. **Virtual machines → Create → Azure virtual machine**. Chọn Ubuntu, size phù hợp, xác thực SSH key, tạo tài khoản quản trị VM.
3. Trong Networking/NSG, cấu hình truy cập tương tự: thử qua SSH tunnel trước; khi public thì chỉ mở web 80/443 và giới hạn SSH. Không mở database/backend.
4. Ghi lại IP, resource group và các tài nguyên đi kèm để kiểm tra sau khi demo.

Nguồn chính thức: [Create a Linux VM in the Azure portal](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-portal).

## 2. Cài công cụ và chuyển source lên VM

SSH vào Ubuntu. Cài Docker Engine và Docker Compose plugin bằng [hướng dẫn Docker cho Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Kiểm tra:

```bash
sudo docker version
sudo docker compose version
python3 --version
```

Nếu thiếu Python/unzip, cài các gói `python3` và `unzip` bằng apt của Ubuntu. Không cần cài Java/Node trực tiếp trên VM vì Dockerfile có bước build và runtime.

Upload file ZIP bằng cơ chế upload/SCP của tài khoản cloud. Ví dụ nếu máy nhóm đã SSH được bằng một key được cấp:

```bash
scp -i PATH_TO_SSH_KEY RideCloud_Nhom8.zip USER@VM_IP:~/
```

`PATH_TO_SSH_KEY`, `USER`, `VM_IP` phải thay bằng thông tin của VM; không dùng nguyên văn. Google Cloud có thể dùng upload qua SSH-in-browser hoặc `gcloud compute scp` tùy cách xác thực của project.

Trên VM:

```bash
unzip RideCloud_Nhom8.zip
cd RideCloud_Nhom8
python3 scripts/setup_env.py
chmod 600 .env
sudo docker compose config --quiet
sudo docker compose --parallel 1 build
sudo docker compose up -d --wait --wait-timeout 600
sudo docker compose ps
sudo docker compose logs --tail=80
```

Mặc định frontend bind `127.0.0.1:3000`. MySQL và backend chỉ có mạng nội bộ. MySQL tự tạo bốn DB/user lúc khởi tạo volume đầu tiên. Đừng ghi đè `.env` bằng mật khẩu mới khi dùng volume đã có dữ liệu.

## 3. Kiểm tra riêng trước bằng SSH tunnel

Ở **máy của nhóm**, giữ một terminal SSH tunnel đang chạy:

```bash
ssh -i PATH_TO_SSH_KEY -L 3000:127.0.0.1:3000 USER@VM_IP
```

Mở `http://localhost:3000` trên máy cá nhân. URL này chuyển request qua tunnel tới app **thực chạy trên VM**, không phải app local. Tắt app local trước để không trùng cổng 3000. Nếu SSH theo phương thức khác (ví dụ gcloud), dùng tùy chọn port forwarding tương ứng.

Cách này giúp demo riêng mà không công khai tài khoản mẫu. Nó cần kết nối SSH hoạt động và không tạo một URL cho mọi người truy cập.

Thực hiện luồng khách → tài xế → hoàn thành → trả tiền thử. Sau đó restart các container và xem lịch sử còn lưu. Chụp `docker compose ps` và log trong SSH làm bằng chứng.

## 4. Khi cần URL HTTPS cho thầy truy cập

Cần domain/subdomain thuộc quyền nhóm và trỏ DNS về IP VM. Mở TCP 80 và 443 tới VM theo firewall/NSG. Trong `.env`, đặt tên host, **không có `https://` hoặc dấu `/`**:

```dotenv
DOMAIN=ride.ten-mien-cua-ban.example
```

Đây là placeholder; phải thay bằng domain thật đã trỏ DNS. Giữ `APP_BIND_ADDRESS=127.0.0.1` vì Caddy giao tiếp với frontend trong mạng container.

```bash
sudo docker compose -f compose.yaml -f compose.cloud.yml up -d --build
sudo docker compose -f compose.yaml -f compose.cloud.yml logs --tail=100 caddy
```

Caddy lấy chứng chỉ và reverse proxy tới frontend theo `docker/Caddyfile`. Việc cấp chứng chỉ cần DNS và kết nối đúng; kiểm tra log nếu chưa thành công. Mở `https://DOMAIN_THAT` rồi chạy lại luồng demo. GPS trên địa chỉ cloud cần secure context và quyền trình duyệt; HTTP trên IP thường không đủ. Xem [Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) và [Automatic HTTPS của Caddy](https://caddyserver.com/docs/automatic-https).

Bản này có tài khoản demo công khai và tự đăng ký tài xế; chưa phù hợp để cung cấp dịch vụ thật cho người lạ. Chỉ công khai bản demo khi nhóm chủ động chọn phạm vi truy cập. Có thể giữ SSH tunnel nếu chỉ cần trình diễn trong lớp.

## 5. Minh chứng nên đưa vào báo cáo

| Minh chứng thật của nhóm | Điều nó chứng minh |
|---|---|
| VM/project/resource group, che thông tin nhạy cảm | Có tài nguyên cloud đã tạo |
| `docker compose ps` có bốn backend | Các microservice chạy trong container riêng |
| Cấu hình DB/user và volume, không chụp mật khẩu | Dữ liệu riêng và lưu bền vững |
| Trình duyệt đi hết một chuyến trên VM | Luồng nghiệp vụ hoạt động sau deploy |
| Tắt/bật riêng Driver rồi khôi phục | Bù trừ và restart một service |
| Dữ liệu vẫn còn sau restart | Volume giữ dữ liệu qua vòng đời container |
| Kiểm tra cổng mạng | Chỉ có đường truy cập cần thiết được mở |

Mẫu câu: “Nhóm triển khai trên một VM [Google Cloud/Azure], chạy Docker Compose; mỗi nghiệp vụ là một container độc lập. Bốn database logic đặt trên MySQL chung. Chưa triển khai autoscaling hoặc HA nhiều máy.” Chỉ dùng quá khứ “đã triển khai” sau khi thao tác thực sự thành công.

## 6. Cập nhật và kết thúc buổi thử

Chạy lại build/up khi sửa mã nguồn. `docker compose restart` chỉ khởi động lại image đang có, không tự đưa code mới vào image. Muốn cập nhật riêng backend có thể build service tương ứng và dùng `up -d --no-deps SERVICE_NAME` khi các phụ thuộc đang chạy.

Dừng app bằng `docker compose down` (thêm hai `-f` nếu đang dùng Caddy); không thêm `-v` nếu muốn giữ dữ liệu. Dừng VM theo console cloud khi không dùng. Kiểm tra riêng disk, IP và tài nguyên còn tồn tại; dừng container không đồng nghĩa ngừng mọi chi phí cloud. Chỉ xóa tài nguyên sau khi nhóm đã có bản sao cần giữ và không còn cần demo.

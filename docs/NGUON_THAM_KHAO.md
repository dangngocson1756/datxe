# Nguồn tham khảo chính thức

Đây là các nguồn để học từng phần. Không có một hướng dẫn được xác nhận làm sẵn đúng toàn bộ bốn dịch vụ và yêu cầu của thầy; RideCloud là mã được viết riêng cho phạm vi demo này.

| Nguồn | Đọc để hiểu phần nào trong bài |
|---|---|
| [Spring — Building a RESTful Web Service](https://spring.io/guides/gs/rest-service) | Controller, HTTP, JSON, Spring Boot |
| [Spring — Accessing Data with JPA](https://spring.io/guides/gs/accessing-data-jpa) | Entity, repository, database |
| [Spring Security — JWT Resource Server](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html) | Kiểm tra bearer token ở backend |
| [Spring Boot 3.5 — System Requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html) | Điều kiện Java và công cụ build |
| [Next.js — Getting Started](https://nextjs.org/docs/app/getting-started) | App Router, React, route handlers |
| [Docker — Get started](https://docs.docker.com/get-started/) | Image, container, volume, network |
| [Docker Compose — Production](https://docs.docker.com/compose/how-tos/production/) | Chạy Compose trên một máy chủ |
| [Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) | Cài runtime container trên VM |
| [Leaflet — Quick Start](https://leafletjs.com/examples/quick-start/) | Bản đồ nền và marker |
| [MDN — Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) | Quyền định vị, secure context, tọa độ trình duyệt |
| [OpenStreetMap — Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/) | Attribution, sử dụng tile đúng URL, không tải hàng loạt |
| [Google Cloud — Create VM](https://cloud.google.com/compute/docs/instances/create-start-instance) | Tạo VM để chạy đồ án |
| [Azure — Create Linux VM](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-portal) | Phương án VM trên Azure |
| [Caddy — Automatic HTTPS](https://caddyserver.com/docs/automatic-https) | Reverse proxy và HTTPS với domain |

Gợi ý thứ tự: REST → JPA → đọc luồng đặt xe của dự án → Docker/Compose → VM. Đọc kèm code thực tế sẽ dễ hơn học toàn bộ Spring Cloud, Kubernetes hoặc khóa clone Uber dài trước khi chạy được bài.

Phiên bản đã dùng trong source: Java 21, Spring Boot 3.5.16, Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3, Leaflet 1.9.4. Maven Wrapper và npm lockfile khóa bộ thư viện của bản này. Khi đổi phiên bản, build/test lại và cập nhật báo cáo; không nói phiên bản này luôn là mới nhất.

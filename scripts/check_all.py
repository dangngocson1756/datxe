"""Kiểm thử HTTP với bốn backend, dùng H2 tạm hoặc Docker Compose/MySQL tách riêng."""

from __future__ import annotations
import argparse, concurrent.futures, json, secrets, tempfile, time, urllib.error, urllib.request, uuid
from pathlib import Path
from run_local import Backend, ROOT, SERVICES, build
from compose_test_backend import ComposeTestBackend

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
OFFSET = 10000
checks = []


def request(
    service,
    path,
    token=None,
    method="GET",
    body=None,
    key=None,
    expected=200,
    internal_key=None,
):
    url = f"http://127.0.0.1:{8081+OFFSET+SERVICES.index(service)}" + path
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if key:
        headers["Idempotency-Key"] = key
    if internal_key:
        headers["X-Internal-Key"] = internal_key
    q = urllib.request.Request(
        url,
        data=None if body is None else json.dumps(body).encode(),
        method=method,
        headers=headers,
    )
    try:
        with opener.open(q, timeout=18) as r:
            status, data = r.status, json.load(r)
    except urllib.error.HTTPError as e:
        status, data = e.code, json.load(e)
    if expected is not None and status != expected:
        raise AssertionError(
            f"{method} {path}: expected {expected}, got {status}; {data}"
        )
    return data if expected is not None else (status, data)


def check(name, condition=True):
    if not condition:
        raise AssertionError(name)
    checks.append(name)
    print("PASS", name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--docker", action="store_true", help="Dùng project Compose và MySQL thử riêng")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output is None:
        args.output = ROOT / "docs" / ("test-results-mysql.json" if args.docker else "test-results.json")
    if args.build and not args.docker:
        build()
    suffix = uuid.uuid4().hex[:8]
    with tempfile.TemporaryDirectory(prefix="ridecloud-test-") as tmp:
        backend = ComposeTestBackend(Path(tmp)) if args.docker else Backend(Path(tmp), OFFSET)
        admin_credentials = {"username": "admin_" + suffix, "password": secrets.token_urlsafe(32)}
        backend.env.update(ADMIN_USERNAME=admin_credentials["username"], ADMIN_PASSWORD=admin_credentials["password"])
        try:
            if args.build and args.docker:
                backend.build()
            for name in SERVICES:
                backend.start(name)
            backend.wait()
            check("Bốn service và bốn database khởi động độc lập")
            admin = request("user", "/api/users/login", method="POST", body=admin_credentials)
            admin_token = admin["token"]
            check("Đăng nhập tài khoản quản trị được khởi tạo từ môi trường", admin["user"]["role"] == "ADMIN")
            request("ride", "/api/rides", expected=401)
            check("API chuyến từ chối khi thiếu JWT")
            request(
                "driver",
                "/internal/drivers/reserve",
                method="POST",
                body={},
                expected=401,
            )
            check("API nội bộ từ chối khi thiếu khóa dịch vụ")

            def register(prefix, role="RIDER"):
                account = request(
                    "user",
                    "/api/users/register",
                    method="POST",
                    body={
                        "username": prefix + suffix,
                        "password": "Test@12345",
                        "name": "Tài khoản kiểm thử",
                        "role": role,
                    },
                )

                assert account["role"] == role and "token" not in account and "password" not in account
                session = request("user", "/api/users/login", method="POST",
                                  body={"username": account["username"], "password": "Test@12345"})
                assert session["user"] == account and session["token"]
                return session

            a, b = register("rider_a_"), register("rider_b_")
            d = register("driver_", "DRIVER")
            driver_id = d["user"]["id"]
            profiles = "/api/drivers/admin/profiles"
            audit_path = "/api/drivers/admin/audit"
            ride_list = "/api/rides/admin/recent"
            attempt_list = "/api/payments/admin/attempts"
            decisions = profiles + "/" + driver_id
            for service, path, method, body in [
                ("driver", profiles, "GET", None), ("driver", audit_path, "GET", None),
                ("driver", decisions + "/approve", "POST", None),
                ("driver", decisions + "/reject", "POST", {"reason": "Kiểm thử"}),
                ("ride", ride_list, "GET", None), ("payment", attempt_list, "GET", None),
            ]:
                for token, status in [(None, 401), (a["token"], 403), (d["token"], 403)]:
                    request(service, path, token, method, body, expected=status)
            check("6 endpoint quản trị trả 401 khi thiếu JWT và 403 cho cả RIDER lẫn DRIVER")
            request("user", "/internal/users/registrations", admin_token, "POST", [driver_id], expected=401)
            check("JWT admin không thay khóa nội bộ để đọc thông tin ngày đăng ký")
            check("Đăng ký hai vai trò chỉ tạo tài khoản, phải đăng nhập mới nhận JWT")
            request(
                "user",
                "/api/users/register",
                method="POST",
                body={
                    "username": "rider_a_" + suffix,
                    "password": "Test@12345",
                    "name": "Trùng",
                    "role": "RIDER",
                },
                expected=409,
            )
            check("Không tạo trùng tên tài khoản")
            request(
                "user",
                "/api/users/login",
                method="POST",
                body={"username": "rider_a_" + suffix, "password": "Wrong@12345"},
                expected=401,
            )
            check("Từ chối mật khẩu sai")
            request(
                "user",
                "/api/users/register",
                method="POST",
                body={
                    "username": "admin_" + suffix,
                    "password": "Test@12345",
                    "name": "Test",
                    "role": "ADMIN",
                },
                expected=400,
            )
            check("Không tự đăng ký vai trò ADMIN")
            me = request("user", "/api/users/me", a["token"])
            check(
                "API hồ sơ không trả mật khẩu hoặc hash",
                "password" not in json.dumps(me).lower(),
            )
            request(
                "driver",
                "/api/drivers/me/profile",
                d["token"],
                "PUT",
                {"vehicle": "Xe kiểm thử", "plate": "TEST-ONLY"},
            )
            request(
                "driver",
                "/api/drivers/me/location",
                d["token"],
                "PUT",
                {"lat": 10.85, "lng": 106.82, "source": "DEMO"},
            )
            pending = request("driver", profiles, admin_token)
            profile = next(p for p in pending if p["id"] == driver_id)
            check("Danh sách mặc định PENDING kèm tên đăng nhập, ngày đăng ký và xe",
                  profile["username"] == d["user"]["username"] and bool(profile["registeredAt"])
                  and profile["vehicle"] == "Xe kiểm thử" and profile["approvalStatus"] == "PENDING"
                  and profile["reviewedAt"] is None)
            request("driver", "/api/drivers/me/availability", d["token"], "PUT", {"online": True}, expected=409)
            nearby = "/api/drivers/nearby?lat=10.85&lng=106.82"
            assert not request("driver", nearby, a["token"])
            request("driver", "/internal/drivers/reserve", method="POST",
                    body={"rideId": str(uuid.uuid4()), "lat": 10.85, "lng": 106.82},
                    internal_key=backend.env["INTERNAL_KEY"], expected=409)
            check("PENDING không bật sẵn sàng, không vào nearby và không được giữ chỗ")
            def review(action, reason=None, expected=200):
                return request("driver", decisions + "/" + action, admin_token, "POST",
                               {"reason": reason} if action == "reject" else None, expected=expected)

            review("reject", "   ", expected=400)
            review("reject", "Đối chiếu mẫu xe")
            rejected = review("reject", "Yêu cầu lặp")
            own = request("driver", "/api/drivers/me", d["token"])
            check("Từ chối cần lý do, retry giữ lý do ban đầu",
                  own["rejectReason"] == rejected["rejectReason"] == "Đối chiếu mẫu xe"
                  and own["approvalStatus"] == "REJECTED")
            request("driver", "/api/drivers/me/profile", d["token"], "PUT", {"vehicle":"Xe đã cập nhật","plate":"TEST-ONLY"})
            request("driver", "/api/drivers/me/availability", d["token"], "PUT", {"online":True}, expected=409)
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                accepted = list(pool.map(lambda _: review("approve"), range(4)))
            log = [x for x in request("driver", audit_path, admin_token) if x["targetDriverId"] == driver_id]
            check("Bốn lệnh duyệt đồng thời trả cùng thời điểm và chỉ thêm một dòng APPROVE",
                  len({x["reviewedAt"] for x in accepted}) == 1 and [x["action"] for x in log] == ["APPROVE", "REJECT"]
                  and all(x["adminId"] == admin["user"]["id"] for x in log) and log[1]["reason"] == "Đối chiếu mẫu xe")
            request("driver", "/api/drivers/me/availability", d["token"], "PUT", {"online": True})
            review("reject", "Thu hồi khi đang online")
            check("Thu hồi đưa tài xế rảnh về OFFLINE và loại khỏi ghép chuyến",
                  request("driver", "/api/drivers/me", d["token"])["status"] == "OFFLINE"
                  and not request("driver", nearby, a["token"]))
            review("approve")
            request(
                "driver",
                "/api/drivers/me/availability",
                d["token"],
                "PUT",
                {"online": True},
            )
            near = request(
                "driver", "/api/drivers/nearby?lat=10.85&lng=106.82", a["token"]
            )
            check(
                "Tìm đúng tài xế ở khu vực thử",
                len(near) == 1 and near[0]["id"] == d["user"]["id"],
            )
            late_id = str(uuid.uuid4())
            request(
                "driver",
                "/internal/drivers/release/" + late_id,
                method="POST",
                body={},
                internal_key=backend.env["INTERNAL_KEY"],
            )
            request(
                "driver",
                "/internal/drivers/reserve",
                method="POST",
                body={"rideId": late_id, "lat": 10.85, "lng": 106.82},
                expected=409,
                internal_key=backend.env["INTERNAL_KEY"],
            )
            check("Yêu cầu giữ xe đến muộn không hồi sinh chuyến đã hủy")
            body = {
                "pickupLabel": "Điểm kiểm thử A",
                "pickupLat": 10.85,
                "pickupLng": 106.82,
                "dropoffLabel": "Điểm kiểm thử B",
                "dropoffLat": 10.86,
                "dropoffLng": 106.83,
            }
            q = request("ride", "/api/rides/quote", a["token"], "POST", body)
            check(
                "Quãng đường 2,20 km áp dụng giá mở cửa 15.000 đ cho 2 km đầu và 8.000 đ/km tiếp theo (16.600 đ)",
                q["distanceMethod"] == "DEMO_ROUTE" and q["distanceKm"] == 2.2
                and q["baseFareVnd"] == 15000 and q["baseDistanceKm"] == 2.0
                and q["totalVnd"] == 16600 and q["ratePerKm"] == 8000,
            )
            short_q = request("ride", "/api/rides/quote", a["token"], "POST", {
                "pickupLabel": "Chợ Bến Thành",
                "pickupLat": 10.7725,
                "pickupLng": 106.6980,
                "dropoffLabel": "Nhà thờ Đức Bà",
                "dropoffLat": 10.7798,
                "dropoffLng": 106.6990,
            })
            check(
                "Chuyến trong phạm vi 2 km đầu trả đúng giá mở cửa 15.000 đ",
                short_q["distanceKm"] <= 2.0 and short_q["totalVnd"] == 15000,
            )
            request(
                "ride",
                "/api/rides/quote",
                a["token"],
                "POST",
                {**body, "pickupLat": 91},
                expected=400,
            )
            check("Từ chối tọa độ ngoài miền hợp lệ")
            request(
                "ride",
                "/api/rides/quote",
                a["token"],
                "POST",
                {**body, "dropoffLat": 10.85, "dropoffLng": 106.82},
                expected=400,
            )
            check("Từ chối điểm đến trùng điểm đón")
            request(
                "ride",
                "/api/rides",
                d["token"],
                "POST",
                body,
                uuid.uuid4().hex,
                expected=403,
            )
            check("Tài xế không được đặt chuyến dưới vai trò khách")
            keys = [uuid.uuid4().hex, uuid.uuid4().hex]

            def race(x):
                return request(
                    "ride",
                    "/api/rides",
                    x[0]["token"],
                    "POST",
                    body,
                    x[1],
                    expected=None,
                )

            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(race, [(a, keys[0]), (b, keys[1])]))
            check(
                "Hai khách cùng đặt chỉ một khách giữ được tài xế",
                sorted(r[0] for r in results) == [200, 409],
            )
            winner = 0 if results[0][0] == 200 else 1
            customer = [a, b][winner]
            other = [a, b][1 - winner]
            ride = results[winner][1]
            rid = ride["id"]
            key = keys[winner]
            check("Quãng đường, điểm rẽ, biểu giá và tổng cước chốt đúng báo giá",
                  all(ride[k] == q[k] for k in ["distanceKm", "viaLat", "viaLng", "baseFareVnd", "baseDistanceKm", "ratePerKm"])
                  and ride["fareVnd"] == q["totalVnd"])
            check(
                "Chuyến được phân đúng tài xế",
                ride["driverId"] == d["user"]["id"] and ride["status"] == "ASSIGNED",
            )
            again = request("ride", "/api/rides", customer["token"], "POST", body, key)
            check("Gửi lại cùng khóa không tạo thêm chuyến", again["id"] == rid)
            request(
                "ride",
                "/api/rides",
                customer["token"],
                "POST",
                {**body, "dropoffLat": 10.87},
                key,
                expected=409,
            )
            check("Không dùng một khóa cho hai nội dung đặt xe")
            request(
                "ride",
                "/api/rides",
                customer["token"],
                "POST",
                body,
                uuid.uuid4().hex,
                expected=409,
            )
            check("Một khách chỉ có một chuyến đang hoạt động")
            request("ride", "/api/rides/" + rid, other["token"], expected=403)
            check("Khách khác không đọc được chuyến riêng")
            request(
                "ride",
                f"/api/rides/{rid}/accept",
                customer["token"],
                "POST",
                {},
                expected=403,
            )
            check("Khách không tự nhận chuyến thay tài xế")
            request(
                "ride", f"/api/rides/{rid}/cancel", d["token"], "POST", {}, expected=403
            )
            check("Tài xế được phân công không thể hủy thay khách")
            request(
                "ride", f"/api/rides/{rid}/start", d["token"], "POST", {}, expected=409
            )
            check("Không bắt đầu chuyến trước bước nhận chuyến")
            request(
                "payment",
                "/api/payments",
                customer["token"],
                "POST",
                {"rideId": rid, "outcome": "SUCCESS"},
                uuid.uuid4().hex,
                expected=409,
            )
            check("Không thanh toán trước khi hoàn thành chuyến")
            for action, field in [("accept", "acceptedAt"), ("start", "startedAt")]:
                path = f"/api/rides/{rid}/{action}"
                first = request("ride", path, d["token"], "POST", {})
                repeated = request("ride", path, d["token"], "POST", {})
                check(f"Gửi lại {action} giữ nguyên mốc {field}", bool(first[field]) and first[field] == repeated[field])
            request(
                "ride",
                f"/api/rides/{rid}/cancel",
                customer["token"],
                "POST",
                {},
                expected=409,
            )
            check("Không hủy chuyến đang di chuyển")
            review("reject", "Đang đối chiếu lại hồ sơ")
            same = request("driver", "/api/drivers/me", d["token"])
            check("Thu hồi giữa chuyến giữ nguyên tài xế và mã chuyến đang phục vụ",
                  same["status"] == "BUSY" and same["currentRideId"] == rid and same["approvalStatus"] == "REJECTED")
            request(
                "driver",
                "/api/drivers/me/location",
                d["token"],
                "PUT",
                {"lat": 10.855, "lng": 106.825, "source": "DEMO"},
            )
            t = request("ride", f"/api/rides/{rid}/tracking", customer["token"])
            check(
                "Theo dõi nhận được vị trí tài xế cập nhật",
                abs(t["driver"]["lat"] - 10.855) < 1e-7,
            )
            request(
                "driver", "/api/drivers/me/location", d["token"], "PUT",
                {"lat": 10.856, "lng": 106.826, "source": "GPS"},
            )
            position = request("ride", f"/api/rides/{rid}/tracking", customer["token"])["driver"]
            check(
                "Tọa độ thử gửi với nguồn GPS được trả đúng qua API theo dõi",
                position["locationSource"] == "GPS"
                and abs(position["lng"] - 106.826) < 1e-7 and bool(position["locationUpdatedAt"]),
            )
            request(
                "driver",
                "/api/drivers/me/availability",
                d["token"],
                "PUT",
                {"online": False},
                expected=409,
            )
            check("Tài xế bận không tự bật tắt để nhận thêm chuyến")
            backend.stop("driver")
            done = request("ride", f"/api/rides/{rid}/complete", d["token"], "POST", {})
            check(
                "Chuyến hoàn thành khi Driver tạm ngừng và giữ cờ đồng bộ",
                done["status"] == "COMPLETED" and done["releasePending"],
            )
            backend.start("driver")
            backend.wait(["driver"])
            deadline = time.monotonic() + 35
            while time.monotonic() < deadline:
                done = request("ride", "/api/rides/" + rid, customer["token"])
                if not done["releasePending"]:
                    break
                time.sleep(1)
            driver = request("driver", "/api/drivers/me", d["token"])
            recovered = (done["releasePending"], driver["status"], driver["approvalStatus"], driver["currentRideId"])
            assert recovered == (False, "OFFLINE", "REJECTED", None), f"Trạng thái sau khi nhả tài xế: {recovered}"
            check("Tự đồng bộ giải phóng tài xế về OFFLINE sau khi dịch vụ phục hồi")
            review("approve")
            request("driver", "/api/drivers/me/availability", d["token"], "PUT", {"online": True})
            repeated = request("ride", f"/api/rides/{rid}/complete", d["token"], "POST", {})
            check("Gửi lại hoàn thành giữ nguyên thời điểm kết thúc", done["completedAt"] == repeated["completedAt"])
            request("ride", f"/api/rides/{rid}/tracking", customer["token"], expected=409)
            check("Lịch sử chuyến đã kết thúc không tiết lộ vị trí hiện tại của tài xế")
            request("payment", "/api/payments", d["token"], "POST",
                    {"rideId": rid, "outcome": "SUCCESS"}, uuid.uuid4().hex, expected=403)
            check("Tài xế không thể thanh toán thay khách")
            badkey = uuid.uuid4().hex
            failed = request(
                "payment",
                "/api/payments",
                customer["token"],
                "POST",
                {"rideId": rid, "outcome": "FAILED"},
                badkey,
            )
            check(
                "Mô phỏng được thanh toán thất bại",
                failed["status"] == "FAILED" and failed["attempts"] == 1,
            )
            repeat = request(
                "payment",
                "/api/payments",
                customer["token"],
                "POST",
                {"rideId": rid, "outcome": "FAILED"},
                badkey,
            )
            check(
                "Retry cùng yêu cầu thất bại không tăng số lần thu",
                repeat["attempts"] == 1,
            )
            request("payment", "/api/payments", customer["token"], "POST",
                    {"rideId": rid, "outcome": "FAILED"}, uuid.uuid4().hex)
            old_retry = request("payment", "/api/payments", customer["token"], "POST",
                                {"rideId": rid, "outcome": "FAILED"}, badkey)
            check("Gửi lại khóa thất bại cũ sau một lần thử khác không thêm dòng",
                  old_retry["attempts"] == len(old_retry["history"]) == 2)
            request("payment", "/api/payments", customer["token"], "POST",
                    {"rideId": rid, "outcome": "SUCCESS"}, badkey, expected=409)
            check("Không đổi kết quả của lần thử cũ bằng cách tái sử dụng khóa")
            paid = request(
                "payment",
                "/api/payments",
                customer["token"],
                "POST",
                {"rideId": rid, "outcome": "SUCCESS", "amountVnd": 1},
                uuid.uuid4().hex,
            )
            check(
                "Thanh toán dùng giá server, bỏ qua giá giả từ client",
                paid["status"] == "SUCCESS"
                and paid["amountVnd"] == q["totalVnd"]
                and paid["attempts"] == 3,
            )
            check("Nhật ký cùng chuyến giữ thứ tự, kết quả, thời điểm và biên nhận",
                  [h["outcome"] for h in paid["history"]] == ["FAILED", "FAILED", "SUCCESS"]
                  and [h["number"] for h in paid["history"]] == [1, 2, 3]
                  and all(h["recordedAt"] for h in paid["history"])
                  and paid["rideId"] == rid and paid["receiptCode"].startswith("DEMO-"))
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                duplicates = list(
                    pool.map(
                        lambda _: request(
                            "payment",
                            "/api/payments",
                            customer["token"],
                            "POST",
                            {"rideId": rid, "outcome": "SUCCESS"},
                            uuid.uuid4().hex,
                        ),
                        range(4),
                    )
                )
            check(
                "Bốn lần bấm lại thanh toán không tạo giao dịch thành công mới",
                all(x["id"] == paid["id"] and x["attempts"] == 3
                    and x["history"] == paid["history"] for x in duplicates),
            )
            request(
                "payment", "/api/payments/ride/" + rid, other["token"], expected=403
            )
            check("Không xem được giao dịch của khách khác")
            concurrent_ride = request(
                "ride", "/api/rides", other["token"], "POST", body, uuid.uuid4().hex
            )
            crid = concurrent_ride["id"]
            for action in ["accept", "start", "complete"]:
                request("ride", f"/api/rides/{crid}/{action}", d["token"], "POST", {})
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                first_payments = list(
                    pool.map(
                        lambda _: request(
                            "payment",
                            "/api/payments",
                            other["token"],
                            "POST",
                            {"rideId": crid, "outcome": "SUCCESS"},
                            uuid.uuid4().hex,
                        ),
                        range(4),
                    )
                )
            check(
                "Bốn yêu cầu thanh toán đầu tiên đồng thời chỉ tạo một giao dịch",
                len({x["id"] for x in first_payments}) == 1
                and all(
                    x["attempts"] == 1 and x["status"] == "SUCCESS"
                    for x in first_payments
                ),
            )
            cancel = request(
                "ride", "/api/rides", customer["token"], "POST", body, uuid.uuid4().hex
            )
            cancelled = request(
                "ride",
                f"/api/rides/{cancel['id']}/cancel",
                customer["token"],
                "POST",
                {},
            )
            check(
                "Hủy trước khi chạy trả tài xế về trạng thái sẵn sàng",
                cancelled["status"] == "CANCELLED"
                and request("driver", "/api/drivers/me", d["token"])["status"]
                == "AVAILABLE",
            )
            backend.stop()
            for service in SERVICES:
                backend.start(service)
            backend.wait()
            persisted = request(
                "payment", "/api/payments/ride/" + rid, customer["token"]
            )
            check(
                "Khởi động lại cả bốn backend vẫn giữ chuyến và thanh toán",
                persisted["id"] == paid["id"] and persisted["status"] == "SUCCESS"
                and persisted["history"] == paid["history"] and persisted["receiptCode"] == paid["receiptCode"],
            )
            admin_restart = request("user", "/api/users/login", method="POST", body=admin_credentials)
            latest = request("ride", ride_list + "?status=COMPLETED", admin_token)
            booked_row = next(r for r in latest if r["id"] == rid)
            check("Admin đọc chuyến hoàn thành với số km và giá đã chốt",
                  all(r["status"] == "COMPLETED" for r in latest) and booked_row["fareVnd"] == ride["fareVnd"]
                  and booked_row["distanceKm"] == ride["distanceKm"] and "requestKey" not in booked_row)
            attempts = request("payment", attempt_list, admin_token)
            own_attempts = [r for r in attempts if r["rideId"] == rid]
            check("Admin đọc các lần thử theo thời gian, kèm tổng trạng thái, tiền và biên nhận",
                  [r["number"] for r in own_attempts] == [3, 2, 1]
                  and [r["outcome"] for r in own_attempts] == ["SUCCESS", "FAILED", "FAILED"]
                  and all(r["amountVnd"] == paid["amountVnd"] and r["paymentStatus"] == "SUCCESS"
                          and r["receiptCode"] == paid["receiptCode"] and r["recordedAt"] and "requestKey" not in r
                          for r in own_attempts))
            for service, path in [("ride", ride_list), ("payment", attempt_list)]:
                assert len(request(service, path + "?limit=1", admin_token)) == 1
                assert len(request(service, path + "?limit=999", admin_token)) <= 200
                request(service, path + "?limit=0", admin_token, expected=400)
            request("ride", ride_list + "?status=UNKNOWN", admin_token, expected=400)
            request("driver", profiles + "?status=UNKNOWN", admin_token, expected=400)
            check("Danh sách admin giới hạn số dòng và từ chối bộ lọc sai")
            request("ride", f"/api/rides/{rid}/cancel", admin_token, "POST", {}, expected=403)
            request("payment", "/api/payments", admin_token, "POST",
                    {"rideId": rid, "outcome":"SUCCESS"}, uuid.uuid4().hex, expected=403)
            check("Admin không thể hủy chuyến hoặc thanh toán thay khách")
            final_log = [x for x in request("driver", audit_path, admin_token) if x["targetDriverId"] == driver_id]
            check("Restart giữ tài khoản admin, quyết định duyệt và sáu dòng nhật ký",
                  admin_restart["user"]["id"] == admin["user"]["id"] and len(final_log) == 6
                  and request("driver", "/api/drivers/me", d["token"])["approvalStatus"] == "APPROVED")
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(
                json.dumps(
                    {
                        "passed": len(checks),
                        "failed": 0,
                        "checks": checks,
                        "environment": ("Docker Compose: four backend containers and four databases in an isolated MySQL instance"
                                        if args.docker else "4 Spring Boot JVM processes; 4 separate H2 file databases; isolated HTTP tests"),
                        "not_run": [
                            "Actual cloud deployment",
                            "Real payment gateway",
                            "Physical GPS device",
                        ],
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
                encoding="utf-8",
            )
            print(f"ALL {len(checks)} INTEGRATION CHECKS PASSED", flush=True)
        except Exception:
            for service in SERVICES:
                path = Path(tmp) / "logs" / f"{service}.log"
                if path.exists():
                    print(
                        "\nLOG "
                        + service
                        + "\n"
                        + "\n".join(path.read_text(errors="replace").splitlines()[-12:])
                    )
            raise
        finally:
            if args.docker:
                backend.close()
            else:
                backend.stop()


if __name__ == "__main__":
    main()

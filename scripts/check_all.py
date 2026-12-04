"""Kiểm thử tích hợp bằng HTTP trên 4 JVM thật, database H2 riêng trong thư mục tạm."""

from __future__ import annotations
import argparse, concurrent.futures, json, tempfile, time, urllib.error, urllib.request, uuid
from pathlib import Path
from run_local import Backend, ROOT, SERVICES, build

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
    parser.add_argument("--output", type=Path, default=ROOT / "docs/test-results.json")
    args = parser.parse_args()
    if args.build:
        build()
    suffix = uuid.uuid4().hex[:8]
    with tempfile.TemporaryDirectory(prefix="ridecloud-test-") as tmp:
        backend = Backend(Path(tmp), OFFSET)
        try:
            for name in SERVICES:
                backend.start(name)
            backend.wait()
            check("Bốn service và bốn database khởi động độc lập")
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
                "Quãng đường hai đoạn được làm tròn 0,01 km và nhân đúng 8.000 đ/km",
                q["distanceMethod"] == "DEMO_ROUTE" and q["distanceKm"] == 2.2
                and q["totalVnd"] == 17600 and q["ratePerKm"] == 8000,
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
            check("Quãng đường, điểm rẽ, đơn giá và tổng cước chốt đúng báo giá",
                  all(ride[k] == q[k] for k in ["distanceKm", "viaLat", "viaLng", "ratePerKm"])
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
            check(
                "Tự đồng bộ giải phóng tài xế sau khi dịch vụ phục hồi",
                not done["releasePending"]
                and driver["status"] == "AVAILABLE"
                and driver["currentRideId"] is None,
            )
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
                "Khởi động lại cả hệ thống vẫn giữ chuyến và thanh toán",
                persisted["id"] == paid["id"] and persisted["status"] == "SUCCESS"
                and persisted["history"] == paid["history"] and persisted["receiptCode"] == paid["receiptCode"],
            )
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(
                json.dumps(
                    {
                        "passed": len(checks),
                        "failed": 0,
                        "checks": checks,
                        "environment": "4 Spring Boot JVM processes; 4 separate persistent H2 databases; HTTP calls; test data isolated",
                        "not_run": [
                            "Docker Compose / MySQL runtime",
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
            backend.stop()


if __name__ == "__main__":
    main()

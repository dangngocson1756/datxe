"""Sinh .env một lần cho Docker Compose. Không in khóa bí mật ra màn hình."""

import os, secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
file = root / ".env"
if file.exists():
    print(".env đã tồn tại; giữ nguyên để khớp dữ liệu MySQL hiện có.")
else:
    lines = [
        "APP_BIND_ADDRESS=127.0.0.1",
        "APP_PORT=3000",
        "DEMO_MODE=true",
        "DOMAIN=your-domain.example",
    ]
    lines += [
        key + "=" + secrets.token_hex(32)
        for key in [
            "JWT_SECRET",
            "INTERNAL_KEY",
            "MYSQL_ROOT_PASSWORD",
            "USER_DB_PASSWORD",
            "DRIVER_DB_PASSWORD",
            "RIDE_DB_PASSWORD",
            "PAYMENT_DB_PASSWORD",
        ]
    ]
    with file.open("x", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    if os.name != "nt":
        file.chmod(0o600)
    print("Đã tạo .env. Tiếp theo: docker compose up --build -d")

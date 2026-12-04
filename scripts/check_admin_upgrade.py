"""Đối chiếu bản ghi MySQL trước và sau nâng cấp hoặc restart bằng Docker Compose."""

import argparse
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLES = {
    "ridecloud_user.accounts": "id",
    "ridecloud_driver.drivers": "id",
    "ridecloud_driver.reservations": "id",
    "ridecloud_ride.rides": "id",
    "ridecloud_payment.payments": "ride_id",
    "ridecloud_payment.payment_attempts": "id",
    "ridecloud_driver.admin_audit_log": "id",
}


def query(sql):
    result = subprocess.run(
        ["docker", "compose", "exec", "-T", "mysql", "sh", "-c",
         'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --protocol=socket -uroot --batch --skip-column-names'],
        cwd=ROOT, input=sql, text=True, encoding="utf-8", capture_output=True, check=True,
    )
    return [line.split("\t") for line in result.stdout.splitlines()]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["capture", "verify"])
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    verify = args.mode == "verify"
    old = json.loads(args.snapshot.read_text(encoding="utf-8")) if verify else {}
    snapshot = {}
    for table, key in TABLES.items():
        if verify and table not in old:
            continue
        schema, name = table.split(".")
        columns = [r[0] for r in query(
            f"SELECT column_name FROM information_schema.columns WHERE table_schema='{schema}' "
            f"AND table_name='{name}' ORDER BY ordinal_position")]
        if not columns and not verify and name == "admin_audit_log":
            continue  # Bảng này chưa có trước khi nâng cấp.
        fields = old[table]["columns"] if verify else columns
        if not fields or not set(fields).issubset(columns):
            raise SystemExit(f"Thiếu bảng hoặc cột gốc ở {table}.")
        # CAST giữ phần thập phân của km và tọa độ trước khi HEX. JSON_ARRAY giữ cả NULL.
        # Mốc nâng cấp đầu tiên dùng HEX trực tiếp, cần cùng cách mã hóa khi đối chiếu mốc đó.
        encoding = old[table].get("encoding", "hex") if verify else "binary-hex"
        encoded = ",".join(
            f"HEX(CAST(`{c}` AS BINARY))" if encoding == "binary-hex" else f"HEX(`{c}`)"
            for c in fields
        )
        hashes = dict(query(f"SELECT {key}, SHA2(JSON_ARRAY({encoded}),256) FROM {table} ORDER BY {key}"))
        if verify:
            expected = old[table]["hash"]
            if any(hashes.get(k) != v for k, v in expected.items()):
                raise SystemExit(f"Có bản ghi gốc bị thiếu hoặc đã thay đổi ở {table}.")
            print(f"{table}: khớp {len(expected)} bản ghi gốc")
        else:
            snapshot[table] = {"columns": fields, "encoding": encoding, "hash": hashes}
            print(f"{table}: {len(hashes)} bản ghi")

    if verify:
        drivers = old["ridecloud_driver.drivers"]
        if "approval_status" not in drivers["columns"]:
            statuses = dict(query("SELECT id, approval_status FROM ridecloud_driver.drivers"))
            if any(statuses.get(k) != "APPROVED" for k in drivers["hash"]):
                raise SystemExit("Có hồ sơ cũ chưa được chuyển thành APPROVED.")
            print("Tất cả hồ sơ tài xế cũ đã thành APPROVED.")
    else:
        with args.snapshot.open("x", encoding="utf-8") as f:
            json.dump(snapshot, f)


if __name__ == "__main__":
    main()

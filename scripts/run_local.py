"""Chạy bốn Spring Boot service và Next.js trên máy cá nhân. Chỉ dùng thư viện chuẩn Python."""

from __future__ import annotations
import argparse, json, os, secrets, shutil, signal, subprocess, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVICES = ["user", "driver", "ride", "payment"]


def call(cmd, cwd):
    print("> " + " ".join(str(x) for x in cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)


def build():
    if not shutil.which("java"):
        raise RuntimeError("Cần cài JDK 21 và thêm java vào PATH.")
    mvn = shutil.which("mvn") or str(
        ROOT / "backend" / ("mvnw.cmd" if os.name == "nt" else "mvnw")
    )
    if not Path(mvn).exists():
        raise RuntimeError(
            "Chưa tìm thấy Maven. Cài Maven hoặc dùng Maven Wrapper trong backend."
        )
    call([mvn, "-B", "package"], ROOT / "backend")


def secrets_for(data: Path):
    data.mkdir(parents=True, exist_ok=True)
    f = data / "local-secrets.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    value = {
        "JWT_SECRET": secrets.token_urlsafe(48),
        "INTERNAL_KEY": secrets.token_urlsafe(40),
    }
    with f.open("x", encoding="utf-8") as h:
        json.dump(value, h)
    if os.name != "nt":
        f.chmod(0o600)
    return value


def health(port, timeout=2):
    # Bỏ proxy của hệ điều hành khi kiểm tra localhost.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(
            f"http://127.0.0.1:{port}/actuator/health", timeout=timeout
        ) as r:
            return json.load(r).get("status") == "UP"
    except Exception:
        return False


class Backend:
    def __init__(self, data: Path, offset=0):
        self.data, self.offset = data.resolve(), offset
        self.processes, self.logs = {}, {}
        self.env = os.environ.copy()
        self.env.update(secrets_for(self.data))
        self.env.update(
            DEMO_MODE="true",
            USER_URL=f"http://127.0.0.1:{8081+offset}",
            DRIVER_URL=f"http://127.0.0.1:{8082+offset}",
            RIDE_URL=f"http://127.0.0.1:{8083+offset}",
        )
        (self.data / "logs").mkdir(exist_ok=True)

    def start(self, name):
        i = SERVICES.index(name)
        jar = ROOT / "backend" / f"{name}-service/target/{name}-service-1.0.0.jar"
        if not jar.exists():
            raise RuntimeError(f"Chưa có {jar.name}; hãy build backend trước.")
        if health(8081 + self.offset + i):
            raise RuntimeError(
                f"Cổng {8081+self.offset+i} đang được dùng. Hãy tắt phiên chạy cũ."
            )
        env = self.env.copy()
        if name != "user":
            for key in ("ADMIN_USERNAME", "ADMIN_PASSWORD", "ADMIN_NAME"):
                env.pop(key, None)
        env.update(
            PORT=str(8081 + self.offset + i),
            DB_URL="jdbc:h2:file:"
            + str(self.data / name).replace("\\", "/")
            + ";MODE=MySQL;DB_CLOSE_ON_EXIT=FALSE;WRITE_DELAY=0",
            DB_USER="sa",
            DB_PASSWORD="",
        )
        self.logs[name] = (self.data / "logs" / f"{name}.log").open("ab")
        self.processes[name] = subprocess.Popen(
            [
                "java",
                "-Xms32m",
                "-Xmx192m",
                "-XX:ActiveProcessorCount=2",
                "-jar",
                str(jar),
            ],
            cwd=ROOT,
            env=env,
            stdout=self.logs[name],
            stderr=subprocess.STDOUT,
        )

    def wait(self, names=None, timeout=300):
        names = names or SERVICES
        start = time.monotonic()
        while time.monotonic() - start < timeout:
            for name in names:
                if self.processes[name].poll() is not None:
                    raise RuntimeError(
                        f"{name}-service dừng khởi động; xem {self.data}/logs/{name}.log"
                    )
            if all(health(8081 + self.offset + SERVICES.index(name)) for name in names):
                return
            time.sleep(0.7)
        missing = [n for n in names if not health(8081 + self.offset + SERVICES.index(n))]
        raise RuntimeError(
            f"Chờ {timeout} giây nhưng {', '.join(missing)} chưa sẵn sàng. "
            f"Xem log trong {self.data / 'logs'}."
        )

    def stop(self, name=None):
        for n in [name] if name else list(self.processes):
            p = self.processes.get(n)
            if p and p.poll() is None:
                p.terminate()
                try:
                    p.wait(timeout=12)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait()
            if n in self.logs:
                self.logs.pop(n).close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-build", action="store_true", help="Dùng các JAR đã build")
    parser.add_argument("--backend-only", action="store_true")
    parser.add_argument("--port-offset", type=int, default=0)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    if not args.no_build:
        build()
    backend = Backend(args.data_dir, args.port_offset)
    front = None
    try:
        for name in SERVICES:
            backend.start(name)
        print("Đang khởi động 4 service…", flush=True)
        backend.wait()
        print("Backend sẵn sàng.", flush=True)
        if not args.backend_only:
            npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
            if not npm:
                raise RuntimeError("Cần cài Node.js 22 LTS để chạy frontend.")
            if not (ROOT / "frontend/node_modules").exists():
                call([npm, "ci", "--no-audit", "--no-fund"], ROOT / "frontend")
            env = os.environ.copy()
            for key in ("ADMIN_USERNAME", "ADMIN_PASSWORD", "ADMIN_NAME"):
                env.pop(key, None)
            for i, name in enumerate(SERVICES, 8081):
                env[name.upper() + "_URL"] = f"http://127.0.0.1:{i+args.port_offset}"
            env["NEXT_TELEMETRY_DISABLED"] = "1"
            front = subprocess.Popen(
                [npm, "run", "dev"], cwd=ROOT / "frontend", env=env
            )
            print("Mở http://localhost:3000 — Ctrl+C để dừng toàn bộ.", flush=True)
        while True:
            if any(p.poll() is not None for p in backend.processes.values()):
                raise RuntimeError(
                    "Có service đã dừng. Xem data/logs để biết nguyên nhân."
                )
            if front and front.poll() is not None:
                raise RuntimeError("Frontend đã dừng.")
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nĐang dừng ứng dụng…", flush=True)
    finally:
        if front and front.poll() is None:
            front.terminate()
            try:
                front.wait(timeout=8)
            except subprocess.TimeoutExpired:
                front.kill()
        backend.stop()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError) as e:
        print("Lỗi:", e, file=sys.stderr)
        sys.exit(1)

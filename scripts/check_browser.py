"""Chạy frontend và 4 backend với database tạm rồi kiểm thử giao diện Playwright."""

import os
import secrets
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from run_local import Backend, ROOT, SERVICES


def main():
    frontend = None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with tempfile.TemporaryDirectory(prefix="ridecloud-browser-") as folder:
        backend = Backend(Path(folder), offset=20000)
        backend.env.update(ADMIN_USERNAME="admin_ui_test", ADMIN_PASSWORD=secrets.token_urlsafe(32))
        with (Path(folder) / "frontend.log").open("w") as log:
            try:
                for name in SERVICES:
                    backend.start(name)
                backend.wait()
                env = os.environ.copy()
                for key in ("ADMIN_USERNAME", "ADMIN_PASSWORD", "ADMIN_NAME", "TEST_ADMIN_USERNAME", "TEST_ADMIN_PASSWORD"):
                    env.pop(key, None)
                for index, name in enumerate(SERVICES, 28081):
                    env[name.upper() + "_URL"] = f"http://127.0.0.1:{index}"
                frontend = subprocess.Popen(
                    [
                        "node",
                        "node_modules/next/dist/bin/next",
                        "start",
                        "-p",
                        "3300",
                        "--hostname",
                        "127.0.0.1",
                    ],
                    cwd=ROOT / "frontend",
                    env=env,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                )
                for _ in range(60):
                    if frontend.poll() is not None:
                        raise RuntimeError(
                            "Frontend không chạy; hãy npm run build trước."
                        )
                    try:
                        with opener.open("http://127.0.0.1:3300", timeout=2):
                            break
                    except Exception:
                        time.sleep(1)
                else:
                    raise RuntimeError("Frontend chưa sẵn sàng sau 60 giây.")
                env["TEST_URL"] = "http://127.0.0.1:3300"
                env["TEST_ADMIN_USERNAME"] = backend.env["ADMIN_USERNAME"]
                env["TEST_ADMIN_PASSWORD"] = backend.env["ADMIN_PASSWORD"]
                subprocess.run(
                    ["node", str(ROOT / "tests/ui/check_ui.cjs")], env=env, check=True
                )
            except Exception:
                log.flush()
                print(
                    (Path(folder) / "frontend.log").read_text(errors="replace")[-4000:]
                )
                raise
            finally:
                if frontend and frontend.poll() is None:
                    frontend.terminate()
                    try:
                        frontend.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        frontend.kill()
                        frontend.wait()
                backend.stop()


if __name__ == "__main__":
    main()

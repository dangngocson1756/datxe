"""Chạy các image RideCloud trong project kiểm thử, với MySQL trên bộ nhớ tạm."""

import os
import secrets
import subprocess
from uuid import uuid4
from run_local import ROOT, SERVICES


class ComposeTestBackend:
    def __init__(self, folder):
        # Đường dẫn trống thay cho .env của người dùng. Các khóa sau chỉ thuộc bộ test.
        env_file = folder / "test.env"
        env_file.touch()
        self.env = os.environ.copy()
        for key in ("JWT_SECRET", "INTERNAL_KEY", "MYSQL_ROOT_PASSWORD",
                    *(name.upper() + "_DB_PASSWORD" for name in SERVICES)):
            self.env[key] = secrets.token_hex(32)
        self.env.update(DEMO_MODE="true", ADMIN_NAME="Quản trị kiểm thử")
        self.command = ["docker", "compose", "--project-name", "ridecloud-api-" + uuid4().hex[:10],
                        "--env-file", str(env_file), "-f", "compose.yaml", "-f", "tests/compose.api.yaml"]

    def run(self, *args):
        subprocess.run([*self.command, *args], cwd=ROOT, env=self.env, check=True)

    def build(self):
        self.run("build", *(s + "-service" for s in SERVICES))

    def start(self, name):
        self.run("up", "-d", "--no-build", "--pull", "never", name + "-service")

    def wait(self, names=None):
        self.run("up", "-d", "--no-build", "--pull", "never", "--wait", "--wait-timeout", "600",
                 *(name + "-service" for name in (names or SERVICES)))

    def stop(self, name=None):
        self.run("stop", "--timeout", "45", *(s + "-service" for s in ([name] if name else SERVICES)))

    def close(self):
        self.run("down", "--timeout", "45")

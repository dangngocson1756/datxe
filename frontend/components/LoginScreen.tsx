import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, CarFront, Cloud, LoaderCircle, Navigation, ShieldCheck, Users,
} from "lucide-react";
import { api, type Session } from "@/lib/api";
import Brand from "./Brand";

type LoginScreenProps = {
  onLogin: (session: Session) => void;
  initialError: string;
};

export default function LoginScreen({ onLogin, initialError }: LoginScreenProps) {
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [error, setError] = useState(initialError);
  const [loginMode, setLoginMode] = useState<"login" | "register">("login"),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [role, setRole] = useState<"RIDER" | "DRIVER">("RIDER");

  useEffect(() => () => request.current?.abort(), []);

  async function submit(demoUser?: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const mode = demoUser ? "login" : loginMode;
    const credentials = demoUser
      ? { username: demoUser, password: "Demo@12345" }
      : { username, password };
    setBusy(true);
    setError("");
    try {
      const session = await api<Session>("users/" + mode, undefined, {
        method: "POST",
        body: mode === "register" ? { ...credentials, name, role } : credentials,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) onLogin(session);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <main className="login-screen">
      <section className="login-story">
        <Brand />
        <div className="story-copy">
          <span className="eyebrow light">
            MỘT HÀNH TRÌNH. NHIỀU KẾT NỐI.
          </span>
          <h1>
            Chuyến đi của bạn,
            <br />
            <em>bắt đầu từ đây.</em>
          </h1>
          <p>
            Đặt xe, theo dõi tài xế và quản lý chuyến đi trong một không gian
            đơn giản.
          </p>
          <div className="story-route">
            <div>
              <span>A</span> Điểm đón
            </div>
            <i />
            <CarFront size={38} />
            <i />
            <div>
              <span>B</span> Điểm đến
            </div>
          </div>
          <div className="story-tags">
            <span>
              <ShieldCheck size={17} /> Giá rõ ràng
            </span>
            <span>
              <Navigation size={17} /> Theo dõi vị trí
            </span>
            <span>
              <Cloud size={17} /> Kết nối liên tục
            </span>
          </div>
        </div>
        <div className="story-footer">
          ĐỒ ÁN ĐIỆN TOÁN ĐÁM MÂY <span>NHÓM 08</span>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-box">
          <span className="demo-label">
            <span /> MÔI TRƯỜNG HỌC TẬP
          </span>
          <h2>
            {loginMode === "login"
              ? "Chào mừng trở lại"
              : "Bắt đầu hành trình"}
          </h2>
          <p className="subtle">
            {loginMode === "login"
              ? "Đăng nhập để đặt xe hoặc nhận chuyến."
              : "Tạo một tài khoản để trải nghiệm ứng dụng."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {loginMode === "register" && (
              <label>
                Họ và tên
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={100}
                  placeholder="Tên hiển thị của bạn"
                />
              </label>
            )}
            <label>
              Tên đăng nhập
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                maxLength={30}
                autoComplete="username"
                placeholder="Nhập tên đăng nhập"
              />
            </label>
            <label>
              Mật khẩu
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={loginMode === "register" ? 8 : 1}
                maxLength={72}
                autoComplete={
                  loginMode === "register"
                    ? "new-password"
                    : "current-password"
                }
                placeholder="Nhập mật khẩu"
              />
            </label>
            {loginMode === "register" && (
              <label>
                Bạn sử dụng ứng dụng với vai trò
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "RIDER" | "DRIVER")
                  }
                >
                  <option value="RIDER">Khách đặt xe</option>
                  <option value="DRIVER">Tài xế</option>
                </select>
              </label>
            )}
            {error && (
              <div className="inline-error" role="alert">
                {error}
              </div>
            )}
            <button className="primary wide" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <ArrowRight size={18} />
              )}{" "}
              {loginMode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
            </button>
          </form>
          <button
            className="text-button wide"
            disabled={busy}
            onClick={() => {
              setLoginMode(loginMode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {loginMode === "login"
              ? "Chưa có tài khoản? Đăng ký"
              : "Đã có tài khoản? Đăng nhập"}
          </button>
          <div className="demo-login">
            <div className="divider">
              <span>TRẢI NGHIỆM NHANH</span>
            </div>
            <div className="demo-buttons">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void submit("khach")}
              >
                <Users size={17} /> Khách demo
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void submit("taixe1")}
              >
                <CarFront size={17} /> Tài xế 1
              </button>
            </div>
            <p>
              Đăng nhập khác: <b>taixe2</b>, <b>taixe3</b> · mật khẩu{" "}
              <b>Demo@12345</b>.
            </p>
          </div>
          <div className="login-disclaimer">
            <ShieldCheck size={18} />
            <p>
              Tài xế mẫu và thanh toán thử nghiệm phục vụ báo cáo. Không
              chuyển tiền thật.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

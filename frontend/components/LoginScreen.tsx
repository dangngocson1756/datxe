import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, CarFront, Cloud, LoaderCircle, Navigation, ShieldCheck, Users,
} from "lucide-react";
import { api, type Session, type User } from "@/lib/api";
import Brand from "./Brand";

type LoginScreenProps = {
  onLogin: (session: Session) => void;
  initialError: string;
};

export default function LoginScreen({ onLogin, initialError }: LoginScreenProps) {
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [error, setError] = useState(initialError);
  const [mode, setMode] = useState<"login" | "RIDER" | "DRIVER">("login"),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [notice, setNotice] = useState("");
  const registering = mode !== "login";

  useEffect(() => () => request.current?.abort(), []);

  function switchMode(next: typeof mode) {
    setMode(next);
    setPassword("");
    setNotice("");
    setError("");
  }

  async function submit() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const credentials = { username: username.trim(), password };
    setBusy(true);
    setError("");
    try {
      if (registering) {
        const user = await api<User>("users/register", undefined, {
          method: "POST", body: { ...credentials, name, role: mode }, signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        switchMode("login");
        setUsername(user.username);
        setNotice(mode === "DRIVER"
          ? "Đã tạo tài khoản tài xế. Đăng nhập và khai xe để gửi hồ sơ chờ duyệt."
          : "Đã tạo tài khoản khách hàng. Đăng nhập để đặt chuyến đầu tiên.");
      } else {
        const session = await api<Session>("users/login", undefined, {
          method: "POST", body: credentials, signal: controller.signal,
        });
        if (!controller.signal.aborted) onLogin(session);
      }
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
            {mode === "login" ? "Đăng nhập" : mode === "DRIVER" ? "Đăng ký tài xế" : "Đăng ký khách hàng"}
          </h2>
          <p className="subtle">
            {mode === "login"
              ? "Đăng nhập để đặt xe hoặc nhận chuyến."
              : mode === "DRIVER" ? "Sau khi đăng nhập, bạn sẽ thêm xe và chọn vị trí nhận chuyến."
                : "Tạo tài khoản để đặt xe và xem lại lịch sử chuyến của bạn."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {registering && (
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
                pattern={registering ? "[A-Za-z0-9_]{3,30}" : undefined}
                title={registering ? "3–30 ký tự gồm chữ cái không dấu, số hoặc dấu gạch dưới." : undefined}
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
                minLength={registering ? 8 : 1}
                maxLength={72}
                autoComplete={
                  registering
                    ? "new-password"
                    : "current-password"
                }
                placeholder={registering ? "Ít nhất 8 ký tự" : "Nhập mật khẩu"}
              />
            </label>
            {notice && <p role="status" className="auth-notice">{notice}</p>}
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
              {registering ? "Tạo tài khoản" : "Đăng nhập"}
            </button>
          </form>
          {registering ? (
            <button className="text-button wide" disabled={busy} onClick={() => switchMode("login")}>
              Đã có tài khoản? Đăng nhập
            </button>
          ) : <div className="demo-login">
            <div className="divider">
              <span>CHƯA CÓ TÀI KHOẢN?</span>
            </div>
            <div className="demo-buttons">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => switchMode("RIDER")}
              >
                <Users size={17} /> Đăng ký khách hàng
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => switchMode("DRIVER")}
              >
                <CarFront size={17} /> Đăng ký tài xế
              </button>
            </div>
          </div>}
          <div className="login-disclaimer">
            <ShieldCheck size={18} />
            <p>
              Vị trí và thanh toán trong bản local đều được mô phỏng.
              Mỗi giao dịch được lưu trong lịch sử chuyến.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

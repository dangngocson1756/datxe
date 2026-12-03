"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Brand from "@/components/Brand";
import Status from "@/components/Status";
import LoginScreen from "@/components/LoginScreen";
import RideHistory from "@/components/RideHistory";
import PaymentSummary from "@/components/PaymentSummary";
import { poll } from "@/lib/poll";
import {
  ArrowRight,
  CarFront,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cloud,
  Compass,
  History,
  LoaderCircle,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Server,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import {
  activeStates,
  api,
  ApiError,
  booking,
  money,
  places,
  selectRide,
  when,
  type Driver,
  type Health,
  type Place,
  type Quote,
  type Ride,
  type Session,
} from "@/lib/api";
const TripMap = dynamic(() => import("@/components/TripMap"), {
  ssr: false,
  loading: () => (
    <div className="trip-map map-loading">
      <LoaderCircle className="spin" /> Đang mở bản đồ…
    </div>
  ),
});
export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [loginError, setLoginError] = useState("");

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("ridecloud-session");
      if (saved) {
        const stored: Session = JSON.parse(saved);
        if (new Date(stored.expiresAt).getTime() > Date.now()) setSession(stored);
      }
    } catch {
      sessionStorage.removeItem("ridecloud-session");
    }
    setReady(true);
  }, []);

  const logout = useCallback((message = "") => {
    sessionStorage.removeItem("ridecloud-session");
    setSession(null);
    setLoginError(message);
  }, []);

  if (!ready) return <div className="loading-screen"><LoaderCircle className="spin" /> Đang mở RideCloud…</div>;
  if (!session) return <LoginScreen initialError={loginError} onLogin={(next) => {
    sessionStorage.setItem("ridecloud-session", JSON.stringify(next));
    setSession(next);
    setLoginError("");
  }} />;

  return <Workspace key={session.token} session={session} logout={logout} />;
}

function Workspace({ session, logout }: { session: Session; logout: (message?: string) => void }) {
  const [view, setView] = useState("book");
  const [refreshCount, setRefreshCount] = useState(0);
  const [ridesLoaded, setRidesLoaded] = useState(false);
  const [rides, setRides] = useState<Ride[]>([]),
    [nearby, setNearby] = useState<Driver[]>([]),
    [own, setOwn] = useState<Driver | null>(null),
    [tracked, setTracked] = useState<Driver | null>(null);
  const [pickup, setPickup] = useState<Place>(places[0]),
    [dropoff, setDropoff] = useState<Place>(places[1]),
    [quote, setQuote] = useState<Quote | null>(null),
    [quoteError, setQuoteError] = useState("");
  const [health, setHealth] = useState<Health[]>([]),
    [selectedId, setSelectedId] = useState<string | null>(null),
    [newBooking, setNewBooking] = useState(false);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [connectionError, setConnectionError] = useState(""),
    [mapTarget, setMapTarget] = useState<"pickup" | "dropoff">("pickup");
  const [vehicle, setVehicle] = useState("Xe 4 chỗ"),
    [plate, setPlate] = useState(""),
    [simulating, setSimulating] = useState(false);
  const bookingKey = useRef<string | null>(null);
  const simTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const rideRevision = useRef(0);
  const isDriver = session.user.role === "DRIVER";
  const focus = selectRide(rides, selectedId, newBooking);
  const active = focus && activeStates.includes(focus.status) ? focus : undefined;

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      if (simTimer.current) clearInterval(simTimer.current);
      simTimer.current = null;
    };
  }, []);

  const loadHealth = useCallback(async (signal = lifetime.current?.signal) => {
    try {
      const h = await api<{ services: Health[] }>("system/health", undefined, { signal });
      if (!signal?.aborted) setHealth(h.services);
    } catch {
      if (!signal?.aborted) setHealth([]);
    }
  }, []);

  const refresh = useCallback(async (signal = lifetime.current?.signal) => {
    if (signal?.aborted) return;
    const revision = ++rideRevision.current;
    const current = () => !signal?.aborted && revision === rideRevision.current;
    try {
      const items = await api<Ride[]>("rides", session.token, { signal });
      if (!current()) return;
      setRides(items);
      setRidesLoaded(true);
      setConnectionError("");
      if (isDriver) {
        try {
          const driver = await api<Driver>("drivers/me", session.token, { signal });
          if (current()) setOwn(driver);
        } catch (e) {
          if (!current()) return;
          if (e instanceof ApiError && e.status === 404) setOwn(null);
          else throw e;
        }
      }
    } catch (e) {
      if (!current()) return;
      setConnectionError((e as Error).message);
      if (e instanceof ApiError && e.status === 401) {
        logout("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      }
    }
  }, [session.token, isDriver, logout]);

  useEffect(() => poll(loadHealth, 15000), [loadHealth]);
  useEffect(() => poll(refresh, 3000), [refresh]);
  const trackedRideId = focus?.driverId ? focus.id : undefined;
  useEffect(() => {
    setTracked(null);
    if (!trackedRideId) return;
    return poll(async (signal) => {
      try {
        const result = await api<{ driver: Driver }>("rides/" + trackedRideId + "/tracking", session.token, { signal });
        if (!signal.aborted) setTracked(result.driver);
      } catch {
        if (!signal.aborted) setTracked(null);
      }
    }, 3000);
  }, [trackedRideId, session.token, refreshCount]);

  useEffect(() => {
    if (isDriver) return;
    const controller = new AbortController();
    const { signal } = controller;
    setQuote(null);
    setQuoteError("");
    bookingKey.current = null;
    const timer = setTimeout(async () => {
      try {
        const q = await api<Quote>("rides/quote", session.token, {
          method: "POST", body: booking(pickup, dropoff), signal,
        });
        if (!signal.aborted) setQuote(q);
      } catch (e) {
        if (!signal.aborted) setQuoteError((e as Error).message);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pickup, dropoff, session.token, isDriver]);

  useEffect(() => {
    if (isDriver) return;
    setNearby([]);
    return poll(async (signal) => {
      try {
        const drivers = await api<Driver[]>(
          "drivers/nearby?lat=" + pickup.lat + "&lng=" + pickup.lng, session.token, { signal },
        );
        if (!signal.aborted) setNearby(drivers);
      } catch {
        if (!signal.aborted) setNearby([]);
      }
    }, 5000);
  }, [session.token, isDriver, pickup]);

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function book() {
    await run("booking", async () => {
      bookingKey.current ??= crypto.randomUUID();
      try {
        const r = await api<Ride>("rides", session.token, {
          method: "POST",
          body: booking(pickup, dropoff),
          key: bookingKey.current,
        });
        if (r.status === "FAILED" || r.status === "CANCELLED") {
          bookingKey.current = null;
          throw new Error(
            "Yêu cầu trước đã kết thúc. Bạn có thể đặt lại chuyến.",
          );
        }
        setSelectedId(r.id);
        setNewBooking(false);
        setNotice("Đã gửi yêu cầu. Tài xế sẽ xác nhận nhận chuyến.");
        await refresh();
      } catch (e) {
        if (e instanceof ApiError && e.status < 500) bookingKey.current = null;
        throw e;
      }
    });
  }
  async function action(r: Ride, a: string) {
    await run(a, async () => {
      await api("rides/" + r.id + "/" + a, session.token, {
        method: "POST",
        body: {},
      });
      setNotice(
        a === "cancel" ? "Đã hủy chuyến." : "Đã cập nhật trạng thái chuyến.",
      );
      if (simTimer.current) clearInterval(simTimer.current);
      simTimer.current = null;
      setSimulating(false);
      if (a === "cancel") {
        setSelectedId(null);
        setNewBooking(true);
        bookingKey.current = null;
      }
      await refresh();
    });
  }
  async function location(lat: number, lng: number, source = "DEMO") {
    const signal = lifetime.current?.signal;
    if (signal?.aborted) return;
    setOwn(
      await api<Driver>("drivers/me/location", session.token, {
        method: "PUT",
        body: { lat, lng, source },
        signal,
      }),
    );
  }
  function gps() {
    if (!navigator.geolocation) {
      setError("Trình duyệt chưa hỗ trợ định vị.");
      return;
    }
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        if (lifetime.current?.signal.aborted) return;
        try {
          if (isDriver)
            await location(p.coords.latitude, p.coords.longitude, "GPS");
          else
            setPickup({
              label: "Vị trí hiện tại của tôi",
              lat: p.coords.latitude,
              lng: p.coords.longitude,
            });
          setNotice("Đã cập nhật tọa độ từ trình duyệt.");
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy("");
        }
      },
      () => {
        setError(
          "Chưa lấy được vị trí. Hãy cấp quyền định vị và dùng HTTPS hoặc localhost.",
        );
        setBusy("");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }
  function simulate() {
    if (!own || !active) return;
    if (simTimer.current) {
      clearInterval(simTimer.current);
      simTimer.current = null;
      setSimulating(false);
      return;
    }
    let step = 0,
      inFlight = false;
    const from = { lat: own.lat, lng: own.lng };
    const to =
      active.status === "IN_PROGRESS"
        ? { lat: active.dropoffLat, lng: active.dropoffLng }
        : { lat: active.pickupLat, lng: active.pickupLng };
    setSimulating(true);
    simTimer.current = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      step++;
      try {
        await location(
          from.lat + ((to.lat - from.lat) * step) / 20,
          from.lng + ((to.lng - from.lng) * step) / 20,
        );
      } catch (e) {
        setError((e as Error).message);
        step = 20;
      } finally {
        inFlight = false;
      }
      if (step >= 20 && simTimer.current) {
        clearInterval(simTimer.current);
        simTimer.current = null;
        setSimulating(false);
      }
    }, 700);
  }
  const mapPickup = focus
      ? { label: focus.pickupLabel, lat: focus.pickupLat, lng: focus.pickupLng }
      : pickup,
    mapDrop = focus
      ? {
          label: focus.dropoffLabel,
          lat: focus.dropoffLat,
          lng: focus.dropoffLng,
        }
      : dropoff;
  const mapDrivers = isDriver
    ? own
      ? [own]
      : []
    : focus
      ? tracked
        ? [tracked]
        : []
      : nearby;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">
          KHÔNG GIAN {isDriver ? "TÀI XẾ" : "KHÁCH HÀNG"}
        </div>
        <nav aria-label="Điều hướng chính">
          <button
            className={view === "book" ? "nav-item active" : "nav-item"}
            onClick={() => setView("book")}
          >
            <Compass size={20} />
            {isDriver ? "Nhận chuyến" : "Đặt chuyến"}
            <ChevronRight size={15} />
          </button>
          <button
            className={view === "history" ? "nav-item active" : "nav-item"}
            onClick={() => setView("history")}
          >
            <History size={20} />
            Chuyến của tôi<span className="nav-count">{rides.length}</span>
          </button>
          <button
            className={view === "system" ? "nav-item active" : "nav-item"}
            onClick={() => setView("system")}
          >
            <Server size={20} />
            Hệ thống demo
          </button>
        </nav>
        <div className="sidebar-note">
          <Cloud size={26} />
          <h4>
            Mỗi chuyến đi,
            <br />
            một kết nối mới.
          </h4>
          <p>
            Ứng dụng gọi xe
            <br />
            Điện toán đám mây · Nhóm 8
          </p>
        </div>
        <div className="user-card">
          <div className="avatar">{session.user.name[0]?.toUpperCase()}</div>
          <div>
            <strong>{session.user.name}</strong>
            <small>
              {isDriver ? "Tài xế" : "Khách hàng"} · {session.user.username}
            </small>
          </div>
          <button title="Đăng xuất" aria-label="Đăng xuất" onClick={() => logout()}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            Không gian của bạn <ChevronRight size={14} />{" "}
            <b>
              {view === "history"
                ? "Lịch sử chuyến"
                : view === "system"
                  ? "Trạng thái hệ thống"
                  : isDriver
                    ? "Nhận chuyến"
                    : "Đặt xe"}
            </b>
          </span>
          <div>
            <span
              className={
                "live-dot " +
                (health.length === 4 && health.every((h) => h.up)
                  ? ""
                  : "offline")
              }
            />
            <span>
              {health.length === 4 && health.every((h) => h.up)
                ? "Dịch vụ đang hoạt động"
                : "Đang kiểm tra kết nối"}
            </span>
            <button
              className="icon-button"
              aria-label="Làm mới dữ liệu"
              onClick={() => {
                setRefreshCount((count) => count + 1);
                void refresh();
                void loadHealth();
              }}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        <main className="workspace">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                RIDE CLOUD /{" "}
                {view === "history"
                  ? "CHUYẾN ĐI"
                  : view === "system"
                    ? "HẠ TẦNG"
                    : "HÀNH TRÌNH"}
              </span>
              <h1>
                {view === "history"
                  ? "Những chuyến đi của bạn"
                  : view === "system"
                    ? "Kết nối phía sau hành trình"
                    : isDriver
                      ? "Sẵn sàng cho chuyến tiếp theo?"
                      : "Hôm nay, bạn muốn đi đâu?"}
              </h1>
              <p>
                {view === "history"
                  ? "Thông tin chuyến và trạng thái được lưu tại hệ thống."
                  : view === "system"
                    ? "Theo dõi kết nối của bốn dịch vụ chạy độc lập."
                    : isDriver
                      ? "Bật sẵn sàng, nhận chuyến và cập nhật vị trí của bạn."
                      : "Chọn điểm đón và điểm đến. Phần còn lại, để RideCloud kết nối."}
              </p>
            </div>
            <span className="demo-label">
              <span /> BẢN DEMO HỌC TẬP
            </span>
          </div>
          {connectionError && (
            <div className="connection-banner" role="alert">
              {connectionError}{" "}
              <button onClick={() => void refresh()}>Thử lại</button>
            </div>
          )}
          {view === "system" ? (
            <>
              <div className="service-grid">
                {health.map((h, i) => (
                  <article className="card service-card" key={h.name}>
                    <div className="service-icon">
                      <Server size={24} />
                    </div>
                    <span className="eyebrow">SERVICE 0{i + 1}</span>
                    <h3>{h.name}</h3>
                    <p>
                      {
                        [
                          "Tài khoản và xác thực",
                          "Tài xế và vị trí",
                          "Điều phối chuyến và tính phí",
                          "Giao dịch thử nghiệm",
                        ][i]
                      }
                    </p>
                    <span className={"badge " + (h.up ? "success" : "muted")}>
                      <span />
                      {h.up ? "Đang hoạt động" : "Chưa kết nối"}
                    </span>
                    <div className="service-foot">
                      Phản hồi{" "}
                      <b>{h.latency === null ? "—" : h.latency + " ms"}</b>
                    </div>
                  </article>
                ))}
              </div>
              <div className="card system-note">
                <h3>Phạm vi bản demo</h3>
                <p>
                  Mỗi dịch vụ sở hữu dữ liệu riêng và giao tiếp qua REST API.
                  Bản đồ sử dụng OpenStreetMap; đường nối A–B chỉ minh họa. Cước
                  phí dùng khoảng cách Haversine × 1,25 và thời gian ước tính.
                  Thanh toán luôn là mô phỏng, không gửi giao dịch đến ngân
                  hàng.
                </p>
                <button className="secondary" onClick={() => void loadHealth()}>
                  <RefreshCw size={16} /> Kiểm tra lại kết nối
                </button>
              </div>
            </>
          ) : view === "history" ? (
            <RideHistory rides={rides} loading={!ridesLoaded && !connectionError}
              unavailable={!ridesLoaded && !!connectionError} onSelect={(id) => {
              setSelectedId(id);
              setNewBooking(false);
              setView("book");
            }} />
          ) : (
            <div className="booking-grid">
              <section className="booking-column">
                {isDriver ? (
                  <article className="card booking-card">
                    <div className="card-heading">
                      <h3>
                        <CarFront size={20} /> Tài xế
                      </h3>
                      {own && <Status value={own.status} />}
                    </div>
                    {own ? (
                      <>
                        <div className="driver-profile">
                          <div className="driver-avatar">
                            <CarFront size={26} />
                          </div>
                          <div>
                            <strong>{own.name}</strong>
                            <p>
                              {own.vehicle} · {own.plate}
                            </p>
                          </div>
                        </div>
                        <button
                          className={
                            own.status === "OFFLINE"
                              ? "primary wide"
                              : "secondary wide"
                          }
                          disabled={!!busy || own.status === "BUSY"}
                          onClick={() =>
                            void run("online", async () => {
                              setOwn(
                                await api<Driver>(
                                  "drivers/me/availability",
                                  session.token,
                                  {
                                    method: "PUT",
                                    body: { online: own.status === "OFFLINE" },
                                  },
                                ),
                              );
                            })
                          }
                        >
                          {own.status === "OFFLINE"
                            ? "Bật sẵn sàng nhận chuyến"
                            : own.status === "BUSY"
                              ? "Đang phục vụ một chuyến"
                              : "Tạm ngừng nhận chuyến"}
                        </button>
                        <div className="location-info">
                          <MapPin size={16} />
                          <span>
                            {own.lat.toFixed(5)}, {own.lng.toFixed(5)}
                            <small>
                              {own.locationSource === "GPS"
                                ? "Vị trí từ trình duyệt"
                                : "Vị trí giả lập"}{" "}
                              · {when(own.locationUpdatedAt)}
                            </small>
                          </span>
                        </div>
                        <button
                          className="secondary wide"
                          disabled={!!busy}
                          onClick={gps}
                        >
                          <LocateFixed size={16} /> Cập nhật GPS của tôi
                        </button>
                        {active && (
                          <button
                            className="text-button wide"
                            onClick={simulate}
                          >
                            <Navigation size={16} />
                            {simulating
                              ? "Dừng di chuyển mẫu"
                              : "Chạy lộ trình giả lập"}
                          </button>
                        )}
                      </>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void run("profile", async () => {
                            setOwn(
                              await api<Driver>(
                                "drivers/me/profile",
                                session.token,
                                { method: "PUT", body: { vehicle, plate } },
                              ),
                            );
                          });
                        }}
                      >
                        <p className="subtle">
                          Tạo hồ sơ xe để bắt đầu nhận chuyến.
                        </p>
                        <label>
                          Tên xe
                          <input
                            value={vehicle}
                            onChange={(e) => setVehicle(e.target.value)}
                            maxLength={40}
                            required
                          />
                        </label>
                        <label>
                          Biển số
                          <input
                            value={plate}
                            onChange={(e) => setPlate(e.target.value)}
                            maxLength={20}
                            required
                          />
                        </label>
                        <button className="primary wide" disabled={!!busy}>
                          Lưu hồ sơ xe
                        </button>
                      </form>
                    )}
                  </article>
                ) : !active &&
                  (!focus ||
                    focus.status === "FAILED" ||
                    focus.status === "CANCELLED") ? (
                  <article className="card booking-card">
                    <div className="card-heading">
                      <h3>Đặt một chuyến xe</h3>
                      <span className="small-icon">
                        <Route size={19} />
                      </span>
                    </div>
                    <div className="place-input">
                      <span className="point-dot pickup" />
                      <label>
                        ĐIỂM ĐÓN
                        <select
                          aria-label="Điểm đón"
                          value={places.findIndex(
                            (p) => p.label === pickup.label,
                          )}
                          onChange={(e) =>
                            setPickup(places[Number(e.target.value)])
                          }
                        >
                          {!places.some((p) => p.label === pickup.label) && (
                            <option value={-1}>{pickup.label}</option>
                          )}
                          {places.map((p, i) => (
                            <option key={p.label} value={i}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="place-input">
                      <span className="point-dot dropoff" />
                      <label>
                        ĐIỂM ĐẾN
                        <select
                          aria-label="Điểm đến"
                          value={places.findIndex(
                            (p) => p.label === dropoff.label,
                          )}
                          onChange={(e) =>
                            setDropoff(places[Number(e.target.value)])
                          }
                        >
                          {!places.some((p) => p.label === dropoff.label) && (
                            <option value={-1}>{dropoff.label}</option>
                          )}
                          {places.map((p, i) => (
                            <option key={p.label} value={i}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <button
                      className="text-button gps-button"
                      disabled={!!busy}
                      onClick={gps}
                    >
                      <LocateFixed size={15} /> Dùng vị trí hiện tại làm điểm
                      đón
                    </button>
                    <div className="vehicle-choice">
                      <div className="vehicle-illustration">
                        <CarFront size={36} />
                      </div>
                      <div>
                        <strong>RideCloud Car</strong>
                        <p>Xe 4 chỗ · Chuyến riêng</p>
                        <span>
                          <Users size={13} /> 4 hành khách
                        </span>
                      </div>
                      <CheckCircle2 size={22} />
                    </div>
                    {quote ? (
                      <>
                        <div className="trip-estimate">
                          <span>
                            <Route size={16} />
                            {quote.distanceKm.toFixed(2)} km
                          </span>
                          <span>
                            <Clock3 size={16} />
                            Khoảng {quote.durationMinutes} phút
                          </span>
                        </div>
                        <div className="fare-line">
                          <span>Cước dự kiến</span>
                          <strong>{money(quote.totalVnd)}</strong>
                        </div>
                        <details className="fare-details">
                          <summary>Xem cách tính giá</summary>
                          <div>
                            <span>Phí mở cửa</span>
                            <b>{money(quote.baseFare)}</b>
                          </div>
                          <div>
                            <span>Quãng đường · 8.000 đ/km</span>
                            <b>{money(quote.distanceFare)}</b>
                          </div>
                          <div>
                            <span>Thời gian · 500 đ/phút</span>
                            <b>{money(quote.timeFare)}</b>
                          </div>
                          <p>
                            Tổng làm tròn đến 1.000 đ. Quãng đường và thời gian
                            là ước tính; cước được chốt khi đặt chuyến.
                          </p>
                        </details>
                      </>
                    ) : (
                      <p className={quoteError ? "inline-error" : "subtle"}>
                        {quoteError || "Đang tính cước dự kiến…"}
                      </p>
                    )}
                    <button
                      className="primary wide book-button"
                      disabled={!!busy || !quote}
                      onClick={() => void book()}
                    >
                      {busy === "booking" ? (
                        <LoaderCircle size={18} className="spin" />
                      ) : (
                        <ArrowRight size={18} />
                      )}{" "}
                      Đặt chuyến
                    </button>
                    <p className="fine-print">
                      <ShieldCheck size={14} /> Thanh toán thử nghiệm sau khi
                      kết thúc chuyến
                    </p>
                  </article>
                ) : null}
                {focus && (
                  <article className="card ride-card">
                    <div className="card-heading">
                      <h3>Chuyến của bạn</h3>
                      <Status value={focus.status} />
                    </div>
                    <div className="trip-stops">
                      <div>
                        <span className="point-dot pickup" />
                        <p>
                          <small>ĐÓN TẠI</small>
                          {focus.pickupLabel}
                        </p>
                      </div>
                      <div>
                        <span className="point-dot dropoff" />
                        <p>
                          <small>ĐIỂM ĐẾN</small>
                          {focus.dropoffLabel}
                        </p>
                      </div>
                    </div>
                    <div className="ride-meta">
                      <span>
                        {focus.distanceKm.toFixed(2)} km ·{" "}
                        {focus.durationMinutes} phút
                      </span>
                      <strong>{money(focus.fareVnd)}</strong>
                    </div>
                    {focus.driverId && (
                      <div className="assigned-driver">
                        <div className="driver-avatar">
                          <CarFront size={23} />
                        </div>
                        <div>
                          <strong>
                            {isDriver ? focus.riderName : focus.driverName}
                          </strong>
                          <p>
                            {focus.vehicle} · {focus.plate}
                          </p>
                          {!isDriver && (
                            <small>
                              {!tracked ? "Đang lấy vị trí tài xế" : tracked.locationSource === "GPS"
                                ? "Vị trí trình duyệt"
                                : "Tài xế mẫu · vị trí giả lập"}
                            </small>
                          )}
                        </div>
                      </div>
                    )}
                    {activeStates.includes(focus.status) && (
                      <div className="stepper">
                        {[
                          "ASSIGNED",
                          "ACCEPTED",
                          "IN_PROGRESS",
                          "COMPLETED",
                        ].map((s, i) => (
                          <div
                            className={
                              [
                                "ASSIGNED",
                                "ACCEPTED",
                                "IN_PROGRESS",
                                "COMPLETED",
                              ].indexOf(focus.status) >= i
                                ? "done"
                                : ""
                            }
                            key={s}
                          >
                            <span>
                              {[
                                "ASSIGNED",
                                "ACCEPTED",
                                "IN_PROGRESS",
                                "COMPLETED",
                              ].indexOf(focus.status) > i ? (
                                <Check size={11} />
                              ) : (
                                i + 1
                              )}
                            </span>
                            <small>
                              {
                                [
                                  "Ghép xe",
                                  "Nhận chuyến",
                                  "Di chuyển",
                                  "Hoàn tất",
                                ][i]
                              }
                            </small>
                          </div>
                        ))}
                      </div>
                    )}
                    {isDriver && focus.status === "ASSIGNED" && (
                      <button
                        className="primary wide"
                        disabled={!!busy}
                        onClick={() => void action(focus, "accept")}
                      >
                        Nhận chuyến
                      </button>
                    )}
                    {isDriver && focus.status === "ACCEPTED" && (
                      <button
                        className="primary wide"
                        disabled={!!busy}
                        onClick={() => void action(focus, "start")}
                      >
                        Bắt đầu chuyến
                      </button>
                    )}
                    {isDriver && focus.status === "IN_PROGRESS" && (
                      <button
                        className="primary wide"
                        disabled={!!busy}
                        onClick={() => void action(focus, "complete")}
                      >
                        Hoàn thành chuyến
                      </button>
                    )}
                    {!isDriver &&
                      ["REQUESTED", "ASSIGNED", "ACCEPTED"].includes(
                        focus.status,
                      ) && (
                        <button
                          className="secondary wide"
                          disabled={!!busy}
                          onClick={() => void action(focus, "cancel")}
                        >
                          Hủy chuyến
                        </button>
                      )}
                    {focus.status === "COMPLETED" && (
                        <PaymentSummary
                          key={focus.id}
                          ride={focus}
                          session={session}
                          busy={!!busy || !!connectionError}
                          refreshCount={refreshCount}
                        >
                        {!isDriver && (
                          <button
                            className="text-button wide"
                            onClick={() => {
                              setSelectedId(null);
                              setNewBooking(true);
                              bookingKey.current = null;
                            }}
                          >
                            Đặt chuyến khác <ArrowRight size={15} />
                          </button>
                        )}
                      </PaymentSummary>
                    )}
                    {focus.releasePending && (
                      <p className="inline-warning">
                        Đang đồng bộ trạng thái tài xế. Hệ thống sẽ tự thử lại.
                      </p>
                    )}
                    <div className="ride-id">
                      Mã chuyến: {focus.id.slice(0, 8).toUpperCase()}
                    </div>
                  </article>
                )}
                {!isDriver && !active && !focus && (
                  <div className="support-note">
                    <ShieldCheck size={21} />
                    <p>
                      Giá được tính tại hệ thống.
                      <br />
                      <b>Bạn luôn xem được cước trước khi đặt.</b>
                    </p>
                  </div>
                )}
              </section>
              <section className="map-column">
                <article className="card map-card">
                  <div className="map-header">
                    <span>
                      <span className="live-dot" />{" "}
                      {isDriver
                        ? "Vị trí của bạn"
                        : focus
                          ? "Theo dõi chuyến đi"
                          : `${nearby.length} tài xế sẵn sàng gần bạn`}
                    </span>
                    <span className="map-city">TP. HỒ CHÍ MINH</span>
                  </div>
                  <TripMap
                    pickup={mapPickup}
                    dropoff={mapDrop}
                    drivers={mapDrivers}
                    onPick={
                      !focus && !isDriver
                        ? (lat, lng) => {
                            const p = {
                              label:
                                mapTarget === "pickup"
                                  ? "Điểm đón trên bản đồ"
                                  : "Điểm đến trên bản đồ",
                              lat,
                              lng,
                            };
                            mapTarget === "pickup"
                              ? setPickup(p)
                              : setDropoff(p);
                          }
                        : undefined
                    }
                  />
                  <div className="map-footer">
                    <span>
                      <i className="legend-line" /> Đường nối minh họa, không
                      phải lộ trình đường bộ
                    </span>
                    {!focus && !isDriver && (
                      <div className="map-select">
                        <button
                          className={mapTarget === "pickup" ? "selected" : ""}
                          onClick={() => setMapTarget("pickup")}
                        >
                          Chọn điểm đón
                        </button>
                        <button
                          className={mapTarget === "dropoff" ? "selected" : ""}
                          onClick={() => setMapTarget("dropoff")}
                        >
                          Chọn điểm đến
                        </button>
                      </div>
                    )}
                  </div>
                </article>
                <div className="below-map">
                  <article className="card nearby-card">
                    <div className="card-heading">
                      <h3>
                        {isDriver
                          ? "Hướng dẫn nhận chuyến"
                          : "Tài xế quanh điểm đón"}
                      </h3>
                      <Navigation size={18} />
                    </div>
                    {isDriver ? (
                      <ol className="driver-steps">
                        <li>Bật trạng thái sẵn sàng và cập nhật vị trí.</li>
                        <li>Nhận chuyến khi khách đặt xe gần bạn.</li>
                        <li>Bắt đầu, cập nhật vị trí rồi hoàn thành chuyến.</li>
                      </ol>
                    ) : nearby.length ? (
                      <div className="nearby-list">
                        {nearby.slice(0, 3).map((d) => (
                          <div key={d.id}>
                            <span className="mini-car">
                              <CarFront size={20} />
                            </span>
                            <p>
                              <b>{d.name.replace(" · tài xế mẫu", "")}</b>
                              <small>
                                {d.vehicle} · {d.plate}
                              </small>
                            </p>
                            <span>
                              {d.distanceKm?.toFixed(2)}
                              <small>km</small>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="subtle empty-small">
                        Chưa có tài xế rảnh quanh điểm đón. Có thể dùng tài
                        khoản tài xế để bật sẵn sàng.
                      </p>
                    )}
                  </article>
                  <article className="tip-card">
                    <span className="eyebrow">TRẢI NGHIỆM MINH BẠCH</span>
                    <h3>
                      Mọi thông tin,
                      <br />
                      trên cùng một hành trình.
                    </h3>
                    <p>
                      Vị trí mẫu được đánh dấu rõ. Bạn có thể thử cả thanh toán
                      thành công và thất bại.
                    </p>
                    <div>
                      <ShieldCheck size={20} />
                      <span>Không có giao dịch tiền thật</span>
                    </div>
                  </article>
                </div>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <span>RideCloud · Ứng dụng gọi xe</span>
            <span>Đồ án Điện toán đám mây — Nhóm 8</span>
          </footer>
        </main>
      </div>
      {(error || notice) && (
        <div
          className={"toast " + (error ? "error" : "ok")}
          role={error ? "alert" : "status"}
        >
          <span>{error || notice}</span>
          <button
            aria-label="Đóng thông báo"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}

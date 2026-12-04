"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CarFront, ClipboardList, CreditCard, LogOut, RefreshCw, Route } from "lucide-react";
import { api, ApiError, labels, money, when, type Approval, type Ride, type Session } from "@/lib/api";
import Brand from "./Brand";
import Status from "./Status";

type Profile = {
  id: string; name: string; username: string | null; registeredAt: string | null;
  vehicle: string; plate: string; approvalStatus: Approval; rejectReason: string | null; reviewedAt: string | null;
};
type RideRow = Pick<Ride, "id" | "createdAt" | "pickupLabel" | "dropoffLabel" |
  "riderName" | "driverName" | "distanceKm" | "fareVnd" | "status">;
type Attempt = {
  rideId: string; number: number; recordedAt: string; outcome: string;
  amountVnd: number; paymentStatus: string; receiptCode: string | null;
};
type Audit = { id: number; adminId: string; action: string; targetDriverId: string; reason: string | null; createdAt: string };
type Logout = (message?: string) => void;

const tabs = [
  { id: "drivers", title: "Tài xế chờ duyệt", icon: CarFront },
  { id: "rides", title: "Chuyến đi", icon: Route },
  { id: "payments", title: "Thanh toán", icon: CreditCard },
  { id: "audit", title: "Nhật ký", icon: ClipboardList },
] as const;
const expired = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

// Mỗi danh sách có vòng đời riêng khi chuyển tab, đổi bộ lọc hoặc tải lại.
function AdminList<T>({ path, token, logout, empty, children }: {
  path: string; token: string; logout: Logout; empty: string; children: (rows: T[]) => ReactNode;
}) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<T[]>(path, token, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setRows(data);
    }).catch(e => {
      if (controller.signal.aborted) return;
      if (e instanceof ApiError && e.status === 401) logout(expired);
      else setError(e.message);
    });
    return () => controller.abort();
  }, [path, token, retry, logout]);
  if (error) return <div className="connection-banner" role="alert">{error}{" "}
    <button onClick={() => { setError(""); setRetry(n => n + 1); }}>Thử lại</button></div>;
  if (!rows) return <p className="subtle" role="status">Đang tải danh sách…</p>;
  if (!rows.length) return <p className="subtle" role="status">{empty}</p>;
  return children(rows);
}

function DriverCard({ profile: d, token, reviewed, logout }: {
  profile: Profile; token: string; reviewed: (message: string) => void; logout: Logout;
}) {
  const [action, setAction] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function confirm() {
    if (!action || request.current || (action === "reject" && !reason.trim())) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError("");
    try {
      await api("drivers/admin/profiles/" + d.id + "/" + action, token, {
        method: "POST", body: action === "reject" ? { reason: reason.trim() } : undefined, signal: controller.signal,
      });
      if (!controller.signal.aborted) reviewed((action === "approve" ? "Đã duyệt" : "Đã từ chối") + " hồ sơ " + d.name + ".");
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof ApiError && e.status === 401) logout(expired);
      else setError((e as Error).message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return <article className="admin-entry" aria-label={d.username || d.id}>
    <div className="admin-row"><strong>{d.name}</strong><Status value={d.approvalStatus} /></div>
    <p>{d.username || d.id} · {d.vehicle} · {d.plate}</p>
    <small>Ngày đăng ký tài khoản · {d.registeredAt ? when(d.registeredAt) : "Chưa có dữ liệu"}</small>
    {d.reviewedAt && <small>Quyết định gần nhất · {when(d.reviewedAt)}</small>}
    {d.rejectReason && <p>Lý do từ chối · {d.rejectReason}</p>}
    {action ? <form className="review-form" onSubmit={e => { e.preventDefault(); void confirm(); }}>
      <strong>{action === "approve" ? "Duyệt" : "Từ chối"} hồ sơ của {d.name}?</strong>
      {action === "reject" && <label>Lý do từ chối
        <textarea required maxLength={300} value={reason} onChange={e => setReason(e.target.value)} autoFocus />
      </label>}
      {error && <div className="inline-error" role="alert">{error}</div>}
      <div className="admin-actions">
        <button className="primary" disabled={saving || (action === "reject" && !reason.trim())}>
          {saving ? "Đang lưu…" : action === "approve" ? "Xác nhận duyệt" : "Xác nhận từ chối"}
        </button>
        <button type="button" className="secondary" disabled={saving} onClick={() => { setAction(null); setReason(""); setError(""); }}>Quay lại</button>
      </div>
    </form> : <div className="admin-actions">
      {d.approvalStatus !== "APPROVED" && <button className="primary" onClick={() => setAction("approve")}>Duyệt</button>}
      {d.approvalStatus !== "REJECTED" && <button className="secondary" onClick={() => setAction("reject")}>
        {d.approvalStatus === "APPROVED" ? "Thu hồi" : "Từ chối"}
      </button>}
    </div>}
  </article>;
}

export default function AdminScreen({ session, logout }: { session: Session; logout: Logout }) {
  const [tab, setTab] = useState<typeof tabs[number]["id"]>("drivers");
  const [approval, setApproval] = useState<Approval>("PENDING");
  const [rideStatus, setRideStatus] = useState("");
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const listProps = { token: session.token, logout };
  const heading = tabs.find(t => t.id === tab)!.title;
  function reviewed(message: string) { setNotice(message); setVersion(v => v + 1); }
  return <main className="admin-screen">
    <header className="admin-header"><Brand /><button className="secondary" onClick={() => logout()}><LogOut size={16} /> Đăng xuất</button></header>
    <div className="admin-body">
      <h1>Quản trị RideCloud</h1><p className="subtle">{session.user.name} · {session.user.username}</p>
      <div className="admin-tabs" role="tablist" aria-label="Quản trị">
        {tabs.map(({ id, title, icon: Icon }, i) => <button key={id} id={"tab-" + id} role="tab"
          aria-selected={tab === id} aria-controls="admin-content" tabIndex={tab === id ? 0 : -1}
          onClick={() => { setTab(id); setNotice(""); }}
          onKeyDown={e => {
            const order: Record<string, number | undefined> = {
              ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length,
              Home: 0, End: tabs.length - 1,
            };
            const next = order[e.key];
            if (next === undefined) return;
            e.preventDefault();
            document.getElementById("tab-" + tabs[next].id)?.focus();
            setTab(tabs[next].id); setNotice("");
          }}><Icon size={17} aria-hidden="true" />{title}</button>)}
      </div>
      <section className="card admin-panel" role="tabpanel" id="admin-content" aria-labelledby={"tab-" + tab}>
        <div className="admin-row"><h2>{tab === "drivers" ? "Hồ sơ tài xế" : heading}</h2>
          <button className="text-button" onClick={() => { setVersion(v => v + 1); setNotice(""); }}><RefreshCw size={16} /> Làm mới</button>
        </div>
        {notice && <p role="status" className="auth-notice">{notice}</p>}
        {tab === "drivers" && <>
          <label>Trạng thái duyệt<select value={approval} onChange={e => { setApproval(e.target.value as Approval); setNotice(""); }}>
            {(["PENDING", "APPROVED", "REJECTED"] as const).map(s => <option key={s} value={s}>{labels[s]}</option>)}
          </select></label>
          <AdminList<Profile> key={approval + version} path={"drivers/admin/profiles?status=" + approval}
            {...listProps} empty="Chưa có hồ sơ trong trạng thái này.">{rows => rows.map(d =>
              <DriverCard key={d.id} profile={d} {...listProps} reviewed={reviewed} />)}</AdminList>
        </>}
        {tab === "rides" && <>
          <label>Trạng thái chuyến<select value={rideStatus} onChange={e => setRideStatus(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {["REQUESTED", "ASSIGNED", "ACCEPTED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "FAILED"].map(s => <option key={s} value={s}>{labels[s]}</option>)}
          </select></label>
          <AdminList<RideRow> key={rideStatus + version} path={"rides/admin/recent" + (rideStatus ? "?status=" + rideStatus : "")}
            {...listProps} empty="Chưa có chuyến phù hợp.">{rows => rows.map(r => <article key={r.id} className="admin-entry" aria-label={r.id}>
              <div className="admin-row"><strong>{r.pickupLabel} → {r.dropoffLabel}</strong><Status value={r.status} /></div>
              <p>{r.distanceKm.toLocaleString("vi-VN")} km · {money(r.fareVnd)}</p>
              <small>{r.riderName} · {r.driverName || "Chưa có tài xế"}</small>
              <small>{when(r.createdAt)} · Mã chuyến {r.id}</small>
          </article>)}</AdminList>
        </>}
        {tab === "payments" && <>
          <p className="subtle">50 lần thử gần nhất. Giao dịch cũ chỉ có số tổng hợp sẽ không có dòng chi tiết.</p>
          <AdminList<Attempt> key={version} path="payments/admin/attempts" {...listProps} empty="Chưa ghi nhận lần thanh toán nào.">
            {rows => rows.map(a => <article key={a.rideId + "/" + a.number} className="admin-entry" aria-label={a.rideId}>
              <div className="admin-row"><strong>Lần {a.number} · {a.outcome === "FAILED" ? "Thất bại" : "Thành công"}</strong><b>{money(a.amountVnd)}</b></div>
              <p>Trạng thái thanh toán của chuyến · {labels[a.paymentStatus]}</p>
              <small>{when(a.recordedAt)} · Mã chuyến {a.rideId}</small>
              <small>Biên nhận của chuyến · {a.receiptCode || "Chưa có"}</small>
            </article>)}</AdminList>
        </>}
        {tab === "audit" && <AdminList<Audit> key={version} path="drivers/admin/audit" {...listProps} empty="Chưa có quyết định duyệt hồ sơ.">
          {rows => rows.map(e => <article key={e.id} className="admin-entry" aria-label={e.targetDriverId}>
            <div className="admin-row"><strong>{e.action === "APPROVE" ? "Duyệt hồ sơ" : "Từ chối hồ sơ"}</strong><small>{when(e.createdAt)}</small></div>
            <p>Tài xế · {e.targetDriverId}</p><small>Quản trị viên · {e.adminId}</small>
            {e.reason && <p>Lý do · {e.reason}</p>}
          </article>)}</AdminList>}
      </section>
    </div>
  </main>;
}

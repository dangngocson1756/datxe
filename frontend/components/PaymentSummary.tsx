import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CreditCard, LoaderCircle, X } from "lucide-react";
import { api, money, when, type Payment, type Ride, type Session } from "@/lib/api";
import { poll } from "@/lib/poll";

type PaymentState =
  | { kind: "loading" }
  | { kind: "error"; detail?: string }
  | { kind: "ready"; payment: Payment };
type Outcome = "SUCCESS" | "FAILED";

type PaymentSummaryProps = {
  ride: Ride;
  session: Session;
  busy: boolean;
  refreshCount: number;
  children: ReactNode;
};

export default function PaymentSummary({ ride, session, busy, refreshCount, children }: PaymentSummaryProps) {
  const [state, setState] = useState<PaymentState>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const writeRequest = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const attempt = useRef<{ outcome: Outcome; key: string } | null>(null);
  const rideId = ride.id;
  const token = session.token;

  const load = useCallback(async (signal: AbortSignal) => {
    if (writeRequest.current) return;
    const version = revision.current;
    try {
      const payment = await api<Payment>("payments/ride/" + rideId, token, { signal });
      if (signal.aborted || revision.current !== version) return;
      if (payment.rideId !== rideId || !["UNPAID", "FAILED", "SUCCESS"].includes(payment.status)) {
        throw new Error("Trạng thái thanh toán không hợp lệ.");
      }
      setState({ kind: "ready", payment });
      if (payment.status === "SUCCESS") setDialog(false);
    } catch {
      if (!signal.aborted && revision.current === version) {
        setState({ kind: "error" });
        setDialog(false);
      }
    }
  }, [rideId, token]);

  useEffect(() => poll(load, 3000), [load, retry, refreshCount]);
  useEffect(() => () => writeRequest.current?.abort(), []);

  const payment = state.kind === "ready" ? state.payment : undefined;
  const canPay = session.user.role === "RIDER" && ride.riderId === session.user.id
    && ride.status === "COMPLETED" && (payment?.status === "UNPAID" || payment?.status === "FAILED");

  async function pay(outcome: Outcome) {
    if (!canPay || busy || writeRequest.current) return;
    const controller = new AbortController();
    writeRequest.current = controller;
    revision.current++;
    setSubmitting(true);
    try {
      if (attempt.current?.outcome !== outcome) {
        attempt.current = { outcome, key: crypto.randomUUID() };
      }
      const result = await api<Payment>("payments", token, {
        method: "POST",
        body: { rideId, outcome },
        key: attempt.current.key,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (result.rideId !== rideId || !["SUCCESS", "FAILED"].includes(result.status)) {
        throw new Error("Phản hồi thanh toán không hợp lệ.");
      }
      attempt.current = null;
      setState({ kind: "ready", payment: result });
    } catch (e) {
      if (!controller.signal.aborted) {
        setState({ kind: "error", detail: (e as Error).message });
      }
    } finally {
      if (!controller.signal.aborted) {
        writeRequest.current = null;
        setSubmitting(false);
        setDialog(false);
      }
    }
  }

  return (
    <div className="payment-summary">
      {state.kind === "loading" && <p role="status">Đang tải trạng thái thanh toán…</p>}
      {state.kind === "error" && (
        <>
          <p role="alert">Chưa lấy được trạng thái thanh toán</p>
          {state.detail && <p className="subtle">{state.detail}</p>}
          <button className="secondary wide" onClick={() => {
            setState({ kind: "loading" });
            setRetry((n) => n + 1);
          }}>Thử lại</button>
        </>
      )}
      {payment?.status === "SUCCESS" && (
        <>
          <div className="paid" role="status"><CheckCircle2 size={20} /> Đã thanh toán thử nghiệm</div>
          <p>Mã biên nhận: <b className="receipt-code">{payment.receiptCode}</b></p>
        </>
      )}
      {payment?.status === "UNPAID" && <p>Chuyến đã hoàn thành, đang chờ thanh toán.</p>}
      {payment?.status === "FAILED" && <p role="status">Giao dịch thử trước chưa thành công.</p>}
      {payment && payment.attempts > 0 && (
        <section className="payment-history" aria-label="Lịch sử thanh toán">
          <h4>Lịch sử thanh toán</h4>
          <p>Số tiền của chuyến <strong>{money(payment.amountVnd)}</strong></p>
          {payment.history.length < payment.attempts &&
            <p>Giao dịch của phiên bản cũ có tổng cộng {payment.attempts} lần thử.
              {payment.updatedAt && <> Cập nhật gần nhất lúc {when(payment.updatedAt)}.</>}
              {" "}Một số lần thử cũ chưa có chi tiết riêng.</p>}
          {payment.history.length > 0 && <ol>
            {payment.history.map(a => <li key={a.number}>
              <span>Lần {a.number} · {a.outcome === "SUCCESS" ? "Thành công" : "Thất bại"}</span>
              <time dateTime={a.recordedAt}>{when(a.recordedAt)}</time>
            </li>)}
          </ol>}
        </section>
      )}
      {canPay && (
        <button className="primary wide" disabled={busy || submitting} onClick={() => setDialog(true)}>
          <CreditCard size={17} /> Thanh toán thử nghiệm
        </button>
      )}
      {children}
      {dialog && canPay && createPortal(
        <div className="modal-backdrop" role="presentation">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Đóng thanh toán"
              onClick={() => setDialog(false)}
              disabled={submitting}
            >
              <X size={20} />
            </button>
            <div className="modal-icon">
              <CreditCard size={27} />
            </div>
            <span className="eyebrow">THANH TOÁN MÔ PHỎNG</span>
            <h2 id="payment-title">Hoàn tất hành trình</h2>
            <p>
              {ride.pickupLabel} → {ride.dropoffLabel}
            </p>
            <strong className="modal-amount">{money(ride.fareVnd)}</strong>
            <p className="subtle">
              Không nhập thông tin thẻ. Không chuyển tiền thật. Số tiền được lấy
              từ chuyến đã hoàn thành.
            </p>
            <button
              className="primary wide"
              disabled={busy || submitting}
              onClick={() => void pay("SUCCESS")}
            >
              {submitting ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <CheckCircle2 size={17} />
              )}{" "}
              Xác nhận thanh toán thử
            </button>
            <button
              className="text-button wide"
              disabled={busy || submitting}
              onClick={() => void pay("FAILED")}
            >
              Thử kết quả thất bại
            </button>
          </section>
        </div>, document.body)}
    </div>
  );
}

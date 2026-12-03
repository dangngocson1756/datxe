import { ArrowUpRight, LoaderCircle, Route } from "lucide-react";
import { money, when, type Ride } from "@/lib/api";
import Status from "./Status";

type RideHistoryProps = {
  rides: Ride[];
  onSelect: (id: string) => void;
  loading?: boolean;
  unavailable?: boolean;
};

export default function RideHistory({ rides, onSelect, loading, unavailable }: RideHistoryProps) {
  if (rides.length === 0 && (loading || unavailable)) {
    return (
      <section className="card history-card" aria-label="Lịch sử gần đây">
        <div className="empty" role="status">
          {loading && <LoaderCircle size={24} className="spin" />}
          <p>{loading ? "Đang tải lịch sử chuyến…" : "Chưa lấy được lịch sử chuyến."}</p>
        </div>
      </section>
    );
  }
  const completed = rides.filter((r) => r.status === "COMPLETED");
  return (
    <>
      <div className="stats-row">
        <div className="card metric">
          <span>Tổng số chuyến hiển thị</span>
          <strong>
            {rides.length}
            <small>chuyến</small>
          </strong>
        </div>
        <div className="card metric">
          <span>Đã hoàn thành</span>
          <strong>
            {completed.length}
            <small>chuyến</small>
          </strong>
        </div>
        <div className="card metric">
          <span>Tổng cước chuyến hoàn thành</span>
          <strong className="money-metric">
            {money(completed.reduce((n, r) => n + r.fareVnd, 0))}
          </strong>
        </div>
      </div>
      <section className="card history-card">
        <div className="card-heading">
          <h3>Lịch sử gần đây</h3>
          <span className="subtle">Tối đa 50 chuyến</span>
        </div>
        {!rides.length ? (
          <div className="empty">
            <Route size={35} />
            <h3>Chưa có chuyến đi</h3>
            <p>Chuyến đầu tiên của bạn sẽ xuất hiện tại đây.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Hành trình</th>
                  <th>Thời gian</th>
                  <th>Cước phí</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rides.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.pickupLabel}</b>
                      <small>→ {r.dropoffLabel}</small>
                    </td>
                    <td>{when(r.createdAt)}</td>
                    <td>
                      <b>{money(r.fareVnd)}</b>
                    </td>
                    <td>
                      <Status value={r.status} />
                    </td>
                    <td>
                      <button
                        className="text-button"
                        aria-label={"Xem chuyến " + r.id}
                        onClick={() => onSelect(r.id)}
                      >
                        Chi tiết <ArrowUpRight size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

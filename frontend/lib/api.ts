export type User = {
  id: string;
  username: string;
  name: string;
  role: "RIDER" | "DRIVER" | "ADMIN";
};
export type Session = { token: string; user: User; expiresAt: string };
export type Place = { label: string; lat: number; lng: number };
export type Approval = "PENDING" | "APPROVED" | "REJECTED";
export type Driver = {
  id: string;
  name: string;
  vehicle: string;
  plate: string;
  status: string;
  lat: number;
  lng: number;
  locationSource: string;
  locationUpdatedAt: string;
  distanceKm?: number;
  currentRideId?: string;
  approvalStatus?: Approval;
  rejectReason?: string | null;
  reviewedAt?: string | null;
};
export type Ride = {
  id: string;
  riderId: string;
  riderName: string;
  driverId: string;
  driverName: string;
  vehicle: string;
  plate: string;
  pickupLabel: string;
  dropoffLabel: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  viaLat: number | null;
  viaLng: number | null;
  baseFareVnd?: number | null;
  baseDistanceKm?: number | null;
  ratePerKm: number | null;
  durationMinutes: number;
  fareVnd: number;
  status: string;
  createdAt: string;
  releasePending: boolean;
};
export type Quote = {
  distanceKm: number;
  durationMinutes: number;
  viaLat: number;
  viaLng: number;
  baseFareVnd: number;
  baseDistanceKm: number;
  ratePerKm: number;
  totalVnd: number;
  distanceMethod: string;
};
export type Payment = {
  id: string | null;
  rideId: string;
  amountVnd: number;
  status: string;
  attempts: number;
  updatedAt: string | null;
  history: { number: number; recordedAt: string; outcome: "FAILED" | "SUCCESS" }[];
  receiptCode: string | null;
  mode: string;
};
export type Health = { name: string; up: boolean; latency: number | null };
export const places: Place[] = [
  { label: "Chợ Bến Thành", lat: 10.7725, lng: 106.698 },
  { label: "Nhà thờ Đức Bà", lat: 10.7798, lng: 106.699 },
  { label: "Dinh Độc Lập", lat: 10.7771, lng: 106.6953 },
  { label: "Thảo Cầm Viên", lat: 10.7875, lng: 106.7055 },
  { label: "Bitexco Financial Tower", lat: 10.7717, lng: 106.7044 },
  { label: "Landmark 81", lat: 10.7951, lng: 106.7218 },
  { label: "PTIT · Man Thiện", lat: 10.8488, lng: 106.7858 },
];
export const activeStates = [
  "REQUESTED",
  "ASSIGNED",
  "ACCEPTED",
  "IN_PROGRESS",
];
export function selectRide(rides: Ride[], selectedId: string | null, newBooking: boolean) {
  const active = rides.find((ride) => activeStates.includes(ride.status));
  const selected = rides.find((ride) => ride.id === selectedId);
  return selected || active || (newBooking ? undefined : rides[0]);
}

export const labels: Record<string, string> = {
  REQUESTED: "Đang tìm tài xế",
  ASSIGNED: "Đã tìm thấy tài xế",
  ACCEPTED: "Tài xế đã nhận",
  IN_PROGRESS: "Đang di chuyển",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã hủy",
  FAILED: "Chưa thành công",
  SUCCESS: "Đã thanh toán",
  UNPAID: "Chưa thanh toán",
  AVAILABLE: "Sẵn sàng",
  BUSY: "Đang có chuyến",
  OFFLINE: "Ngoại tuyến",
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
};
export const money = (n: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(n);
export const when = (s: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(s));
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  token?: string,
  options: { method?: string; body?: unknown; key?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.key) headers["Idempotency-Key"] = options.key;
  let r: Response;
  try {
    r = await fetch("/api/" + path, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: options.signal,
    });
  } catch (e) {
    if (options.signal?.aborted) throw e;
    throw new ApiError("Chưa kết nối được máy chủ. Hãy kiểm tra kết nối và thử lại.", 503);
  }
  const d = await r.json().catch(() => {
    throw new ApiError("Dịch vụ trả về dữ liệu không hợp lệ.", r.ok ? 502 : r.status);
  });
  if (!r.ok)
    throw new ApiError(d.message || "Yêu cầu chưa thành công.", r.status);
  return d;
}
export const booking = (a: Place, b: Place) => ({
  pickupLabel: a.label,
  pickupLat: a.lat,
  pickupLng: a.lng,
  dropoffLabel: b.label,
  dropoffLat: b.lat,
  dropoffLng: b.lng,
});

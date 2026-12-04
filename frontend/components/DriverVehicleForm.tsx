import { useState } from "react";
import type { Driver } from "@/lib/api";

export default function DriverVehicleForm({ driver, busy, save }: {
  driver?: Driver; busy: boolean; save: (vehicle: string, plate: string) => void;
}) {
  const [vehicle, setVehicle] = useState(driver?.vehicle || "Xe 4 chỗ");
  const [plate, setPlate] = useState(driver?.plate || "");
  return <form onSubmit={e => { e.preventDefault(); save(vehicle, plate); }}>
    {!driver && <p className="subtle">Khai thông tin xe để gửi hồ sơ cho quản trị viên duyệt.</p>}
    <label>Tên xe<input value={vehicle} onChange={e => setVehicle(e.target.value)} maxLength={40} required /></label>
    <label>Biển số<input value={plate} onChange={e => setPlate(e.target.value)} maxLength={20} required /></label>
    <button className="primary wide" disabled={busy || !vehicle.trim() || !plate.trim()}>Lưu hồ sơ xe</button>
  </form>;
}

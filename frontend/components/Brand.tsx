import { Route } from "lucide-react";

export default function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Route size={23} />
      </span>
      <span>
        ride<span className="brand-light">cloud</span>
        <small>ĐIỂM ĐẾN Ở PHÍA TRƯỚC</small>
      </span>
    </div>
  );
}

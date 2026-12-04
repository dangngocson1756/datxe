import type { Ride } from "./api";

type Point = { lat: number; lng: number };

function onSegment(p: Point, a: Point, b: Point) {
  // Các đoạn của lộ trình mẫu luôn cùng vĩ độ hoặc cùng kinh độ.
  const margin = 0.000001;
  return p.lat >= Math.min(a.lat, b.lat) - margin && p.lat <= Math.max(a.lat, b.lat) + margin
    && p.lng >= Math.min(a.lng, b.lng) - margin && p.lng <= Math.max(a.lng, b.lng) + margin;
}

export function demoJourney(from: Point, ride: Ride) {
  const pickup = { lat: ride.pickupLat, lng: ride.pickupLng };
  const dropoff = { lat: ride.dropoffLat, lng: ride.dropoffLng };
  const stops: Point[] = [from];
  if (ride.status !== "IN_PROGRESS") {
    stops.push(pickup);
  } else {
    if (ride.viaLat != null && ride.viaLng != null) {
      const via = { lat: ride.viaLat, lng: ride.viaLng };
      if (!onSegment(from, via, dropoff)) {
        if (!onSegment(from, pickup, via)) stops.push(pickup);
        stops.push(via);
      }
    }
    stops.push(dropoff);
  }
  const lengths = stops.slice(1).map((b, i) => {
    const a = stops[i];
    return Math.hypot(b.lat - a.lat, (b.lng - a.lng) * Math.cos((a.lat + b.lat) * Math.PI / 360));
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return (fraction: number): Point => {
    let remaining = fraction * total;
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i] > 0 && remaining < lengths[i]) {
        const part = remaining / lengths[i];
        return { lat: stops[i].lat + (stops[i + 1].lat - stops[i].lat) * part,
          lng: stops[i].lng + (stops[i + 1].lng - stops[i].lng) * part };
      }
      remaining -= lengths[i];
    }
    return stops[stops.length - 1];
  };
}

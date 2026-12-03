import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  const config = [
    ["User Service", process.env.USER_URL || "http://127.0.0.1:8081"],
    ["Driver Service", process.env.DRIVER_URL || "http://127.0.0.1:8082"],
    ["Ride Service", process.env.RIDE_URL || "http://127.0.0.1:8083"],
    ["Payment Service", process.env.PAYMENT_URL || "http://127.0.0.1:8084"],
  ];
  const services = await Promise.all(
    config.map(async ([name, url]) => {
      const start = Date.now();
      try {
        const res = await fetch(url + "/actuator/health", {
          cache: "no-store",
          signal: AbortSignal.timeout(2500),
        });
        const body = await res.json();
        return {
          name,
          up: res.ok && body.status === "UP",
          latency: Date.now() - start,
        };
      } catch {
        return { name, up: false, latency: null };
      }
    }),
  );
  return NextResponse.json(
    { services, checkedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

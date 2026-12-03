import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
const roots: Record<string, string> = {
  users: process.env.USER_URL || "http://127.0.0.1:8081",
  drivers: process.env.DRIVER_URL || "http://127.0.0.1:8082",
  rides: process.env.RIDE_URL || "http://127.0.0.1:8083",
  payments: process.env.PAYMENT_URL || "http://127.0.0.1:8084",
};
async function proxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (
    !path.length ||
    !roots[path[0]] ||
    path.some(
      (p) => p === "." || p === ".." || p.includes("/") || p.includes("\\"),
    )
  )
    return NextResponse.json(
      { message: "Không tìm thấy API." },
      { status: 404 },
    );
  const body = req.method === "GET" ? undefined : await req.text();
  if (body && Buffer.byteLength(body, "utf8") > 16384)
    return NextResponse.json({ message: "Yêu cầu quá lớn." }, { status: 413 });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  for (const name of ["Authorization", "Idempotency-Key"]) {
    const v = req.headers.get(name);
    if (v) headers[name] = v;
  }
  try {
    const res = await fetch(
      `${roots[path[0]]}/api/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`,
      {
        method: req.method,
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        code: "SERVICE_UNAVAILABLE",
        message: "Chưa kết nối được dịch vụ. Hãy kiểm tra hệ thống và thử lại.",
      },
      { status: 503 },
    );
  }
}
export { proxy as GET, proxy as POST, proxy as PUT };

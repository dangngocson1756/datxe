import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
export const metadata: Metadata = {
  title: "RideCloud · Gọi xe dễ dàng",
  description: "Ứng dụng gọi xe minh họa kiến trúc 4 microservices — Nhóm 8.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}

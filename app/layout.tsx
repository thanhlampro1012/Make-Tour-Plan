import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lên đường, xếp lịch đi chơi",
  description: "Xếp lịch đi chơi theo từng ngày, tính tiền và chia tiền, nhớ đồ phải mang.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}

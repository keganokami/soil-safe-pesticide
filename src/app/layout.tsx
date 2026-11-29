import type { Metadata, Viewport } from "next";
import { SITE_NAME } from "@/domain/site";
import "./globals.css";

const DESCRIPTION =
  "農薬・園芸資材（活力剤・肥料など）の商品名から、マンション共用スペースの区画で使ってよいか（土・川・植栽・住民への影響）を公式情報をもとに判定します";

export const metadata: Metadata = {
  title: SITE_NAME,
  description: DESCRIPTION,
  openGraph: { title: SITE_NAME, description: DESCRIPTION, siteName: SITE_NAME, type: "website", locale: "ja_JP" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#15803d",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body className="antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Panel | 市场观察 · 指数与观点",
  description: "投研 Panel：恒生指数、标普500（SPX）、个股 Ticker、社交媒体观点与机构研报库",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

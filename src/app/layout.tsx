import type { Metadata } from "next";
import { IS_PREVIEW, SITE_NAME, SITE_URL } from "@/lib/site";
// The font ships with the app (Pretendard, OFL) instead of being fetched at build/dev time.
// It is split into unicode-range pieces, so a page loads only the glyphs it shows.
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: "슬라이드별 발표 시간을 재고, 실전에서 말하는 구절을 따라가는 발표 연습 서비스",
  applicationName: SITE_NAME,
  // Preview deployments stay out of search (PRD §4.5); /app adds its own noindex.
  ...(IS_PREVIEW ? { robots: { index: false, follow: false } } : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The app layout may set data-theme on it before React starts.
    <html lang="ko" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

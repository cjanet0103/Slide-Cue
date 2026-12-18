import type { Metadata } from "next";
import { IS_PREVIEW, SITE_NAME, SITE_URL } from "@/lib/site";
// The fonts ship with the app (Fontsource, OFL) instead of being fetched from Google
// at build/dev time: when that download failed, every page fell back to the system font.
// Noto Sans KR is split into unicode-range pieces, so a page loads only the glyphs it shows.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/noto-sans-kr/wght.css";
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
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

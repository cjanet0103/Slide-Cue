import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import styles from "./Public.module.css";

/** Header + footer for the public pages (static HTML, readable without JavaScript). `wide` is the landing page: wider, and its header scrolls away. */
export function PublicShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`${styles.page} ${wide ? styles.wide : ""}`}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link href="/" className={styles.logo}>
            <Logo height={20} />
          </Link>
          <nav className={styles.nav} aria-label="사이트">
            <Link href="/guides/presentation-rehearsal" className={styles.navLink}>
              사용 가이드
            </Link>
            <Link href="/app" className={styles.navButton}>
              앱 열기
            </Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <span className={styles.footerName}>
            <Logo height={18} />
          </span>
          <span>발표 PDF와 말소리는 이 브라우저 밖으로 나가지 않아요.</span>
          <span className={styles.footerLinks}>
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보 처리방침</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

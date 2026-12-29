import Link from "next/link";
import styles from "./Public.module.css";

/** Header + footer for the public pages (static HTML, readable without JavaScript). */
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link href="/" className={styles.logo}>
            SlideCue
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
          <span className={styles.footerName}>SlideCue</span>
          <span>발표 자료와 대본은 이 브라우저 밖으로 나가지 않아요.</span>
          <span className={styles.footerLinks}>
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보 처리방침</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}

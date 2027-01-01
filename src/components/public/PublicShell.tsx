import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { INSTAGRAM, SERVICE_EMAIL } from "@/lib/site";
import styles from "./Public.module.css";

const line = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7 } as const;

const MailIcon = () => (
  <svg {...line} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7.5 8 6 8-6" />
  </svg>
);

const InstagramIcon = () => (
  <svg {...line} aria-hidden="true">
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="16.9" cy="7.1" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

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
          <div className={styles.footerName}>
            <Logo height={22} />
            <p>발표 PDF와 말소리는 이 브라우저 밖으로 나가지 않아요.</p>
          </div>
          <div className={styles.footerGroups}>
            <section>
              <h2>서비스</h2>
              <Link href="/app">연습 시작하기</Link>
              <Link href="/guides/presentation-rehearsal">사용 가이드</Link>
              <Link href="/guides/presentation-rehearsal#faq">자주 묻는 질문</Link>
            </section>
            <section>
              <h2>문의</h2>
              <a href={`mailto:${SERVICE_EMAIL}`}>
                <MailIcon />
                {SERVICE_EMAIL}
              </a>
              <a
                href={`https://www.instagram.com/${INSTAGRAM}/`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`인스타그램 ${INSTAGRAM}`}
              >
                <InstagramIcon />
                {INSTAGRAM}
              </a>
            </section>
          </div>
          <div className={styles.footerEnd}>
            <span>© 2027 SlideCue</span>
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보 처리방침</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

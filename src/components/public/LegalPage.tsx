import type { ReactNode } from "react";
import { PublicShell } from "./PublicShell";
import styles from "./Public.module.css";

/** 이용약관 and 개인정보 처리방침: a title, one line, and titled paragraphs. */
export function LegalPage({ title, lead, items }: { title: string; lead: string; items: { title: string; body: ReactNode }[] }) {
  return (
    <PublicShell>
      <main className={styles.article}>
        <header className={styles.articleHead}>
          <h1 className={styles.articleTitle}>{title}</h1>
          <p className={styles.articleLead}>{lead}</p>
        </header>
        <dl className={styles.faq}>
          {items.map((i) => (
            <div key={i.title} className={styles.faqItem}>
              <dt>{i.title}</dt>
              <dd>{i.body}</dd>
            </div>
          ))}
        </dl>
      </main>
    </PublicShell>
  );
}

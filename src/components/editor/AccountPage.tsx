"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/authClient";
import { passWords } from "@/lib/pass";
import { PASS_READY, usePass } from "@/lib/passClient";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChevronLeftIcon, ChevronRightIcon, FileIcon, InfoIcon, LockIcon } from "@/components/ui/Icons";
import { initials } from "./Account";
import { Row } from "./Settings";
import shell from "./Shell.module.css";
import page from "./Settings.module.css";
import styles from "./AccountPage.module.css";

const PAGES = [
  { href: "/guides/presentation-rehearsal", label: "사용 방법", Icon: InfoIcon },
  { href: "/terms", label: "이용약관", Icon: FileIcon },
  { href: "/privacy", label: "개인정보 처리방침", Icon: LockIcon },
];

/** 내 계정 (SEEUN, 2026-12-30): who is signed in, the pass, help and terms, leaving. A page like 설정. */
export function AccountPage({ onBack, onLogin, onPass }: { onBack: () => void; onLogin: () => void; onPass: () => void }) {
  const { data, isPending } = authClient.useSession();
  const name = data ? data.user.name.trim() || data.user.email : "";

  return (
    <div className={page.page}>
      <header className={page.top}>
        <button type="button" className={page.back} onClick={onBack} aria-label="뒤로" title="뒤로">
          <ChevronLeftIcon />
        </button>
        <h1 className={page.title}>내 계정</h1>
      </header>

      {!isPending && (
        <section className={`${page.card} ${styles.who}`} aria-label="로그인 정보">
          {data && (
            <span className={`${shell.avatar} ${styles.avatar}`} aria-hidden="true">
              {initials(name)}
            </span>
          )}
          <div className={page.words}>
            <strong className={styles.name}>{data ? name : "로그인이 필요해요"}</strong>
            {name !== data?.user.email && (
              <span className={page.text}>{data ? data.user.email : "로그인하면 발표를 더 올리고 AI 피드백을 받을 수 있어요"}</span>
            )}
          </div>
          {!data && <Button onClick={onLogin}>로그인하기</Button>}
        </section>
      )}

      {PASS_READY && data && <PassCard onPass={onPass} />}

      <nav className={page.card} aria-label="도움말과 약관">
        {PAGES.map(({ href, label, Icon }) => (
          // A new tab, so nothing open here is left.
          <Link key={href} href={href} target="_blank" className={styles.link}>
            <Icon />
            <span>{label}</span>
            <ChevronRightIcon className={styles.chevron} width={18} height={18} />
          </Link>
        ))}
      </nav>

      {data && <LeaveCard />}
    </div>
  );
}

function PassCard({ onPass }: { onPass: () => void }) {
  const pass = usePass();
  const [now] = useState(() => Date.now());
  const { title, text } = passWords(pass, now);
  return (
    <section className={page.card} aria-label="구독">
      <Row title={title} text={text}>
        <button type="button" className={page.quiet} onClick={onPass}>
          구독 보기
        </button>
      </Row>
    </section>
  );
}

function LeaveCard() {
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const leave = async () => {
    const { error } = await authClient.deleteUser();
    if (!error) return setLeaving(false);
    // The server lets only a login of the last day be deleted, so nobody else at this computer can.
    setFailed(
      error.code === "SESSION_EXPIRED"
        ? "안전을 위해 로그아웃한 뒤 다시 로그인하고 탈퇴해 주세요."
        : "탈퇴하지 못했어요. 다시 시도해 주세요.",
    );
  };

  return (
    <section className={page.card} aria-label="탈퇴">
      <Row title="회원 탈퇴" text="로그인 정보만 지워지고, 이 브라우저에 있는 발표는 남아요">
        <button
          type="button"
          className={page.quiet}
          onClick={() => {
            setFailed(null);
            setLeaving(true);
          }}
        >
          탈퇴하기
        </button>
      </Row>
      {leaving && (
        <ConfirmDialog
          title="탈퇴하시겠어요?"
          confirmLabel="탈퇴하기"
          danger
          onConfirm={() => void leave()}
          onCancel={() => setLeaving(false)}
        >
          <p>로그인 정보가 서버에서 바로 지워져요. 이 브라우저에 있는 발표는 그대로 남아요.</p>
          {failed && <p role="alert">{failed}</p>}
        </ConfirmDialog>
      )}
    </section>
  );
}

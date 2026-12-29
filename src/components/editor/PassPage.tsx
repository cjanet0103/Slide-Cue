"use client";

import { useState } from "react";
import { authClient } from "@/lib/authClient";
import { PASS_DAYS, PASS_PRICE, daysLeft, koreanDate, passState } from "@/lib/pass";
import { usePass } from "@/lib/passClient";
import { Button } from "@/components/ui/Button";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { PassDialog } from "./PassDialog";
import page from "./Settings.module.css";
import styles from "./PassPage.module.css";

const ROWS = [
  { name: "발표 연습과 연습 결과", free: "모두 사용", pro: "모두 사용" },
  { name: "AI 대본 피드백", free: "1회", pro: "고칠 때마다 다시 받기", note: "하루 한도가 있어요" },
  { name: "심사 기준 올리기", free: "무료 1회에 포함", pro: "발표마다" },
];

/** 이용권 관리: what they have now, what the pass adds, and buying it. A page like 설정. */
export function PassPage({ onBack, onLogin }: { onBack: () => void; onLogin: () => void }) {
  const { data, isPending } = authClient.useSession();
  const pass = usePass();
  const [now] = useState(() => Date.now());
  const [buying, setBuying] = useState(false);

  const state = data ? passState(pass, now) : "free";
  const left = pass.endsAt === null ? 0 : daysLeft(pass.endsAt, now);
  const status = {
    free: { title: "무료로 쓰고 있어요", text: "AI 대본 피드백을 1회 받을 수 있어요" },
    used: { title: "무료로 쓰고 있어요", text: "무료 AI 대본 피드백 1회를 다 썼어요" },
    active: { title: "Pro를 쓰고 있어요", text: `${koreanDate(pass.endsAt ?? now)}까지 쓸 수 있어요` },
    ended: {
      title: "이용권이 끝났어요",
      text: `${koreanDate(pass.endsAt ?? now)}에 끝났어요. 받은 피드백과 연습 기록은 그대로 있어요`,
    },
  }[state];

  return (
    <div className={page.page}>
      <header className={page.top}>
        <button type="button" className={page.back} onClick={onBack} aria-label="뒤로" title="뒤로">
          <ArrowLeftIcon />
        </button>
        <h1 className={page.title}>이용권 관리</h1>
      </header>

      {!isPending && (
        <section className={`${page.card} ${styles.status}`} aria-label="지금 상태">
          <div className={page.words}>
            <strong className={styles.now}>{data ? status.title : "로그인이 필요해요"}</strong>
            <span className={page.text}>{data ? status.text : "로그인하면 내 이용권을 볼 수 있어요"}</span>
          </div>
          {!data && <Button onClick={onLogin}>로그인하기</Button>}
          {data && state === "active" && (
            <div className={styles.left}>
              <span>
                <strong>{left}일</strong> 남았어요
              </span>
              <span className={styles.bar} aria-hidden="true">
                <span style={{ width: `${Math.min(100, (left / PASS_DAYS) * 100)}%` }} />
              </span>
            </div>
          )}
        </section>
      )}

      <section className={`${page.card} ${styles.plans}`} aria-label="무료와 Pro 비교">
        <table className={styles.table}>
          <thead>
            <tr>
              <td />
              <th scope="col">무료</th>
              <th scope="col">
                Pro
                <span>
                  {PASS_DAYS}일 {PASS_PRICE}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.name}>
                <th scope="row">{row.name}</th>
                <td>{row.free}</td>
                <td>
                  {row.pro}
                  {row.note && <span>{row.note}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.buy}>
          <p>
            {state === "active"
              ? "자동으로 다시 결제되지 않아요. 이용권이 끝나면 여기에서 다시 살 수 있어요."
              : `한 번만 결제하고 ${PASS_DAYS}일 동안 써요. 자동으로 다시 결제되지 않아요.`}
          </p>
          {state !== "active" && (
            <Button variant="primary" onClick={data ? () => setBuying(true) : onLogin}>
              {state === "ended" ? "이용권 다시 사기" : "이용권 사기"}
            </Button>
          )}
        </div>
      </section>

      {buying && <PassDialog onClose={() => setBuying(false)} />}
    </div>
  );
}

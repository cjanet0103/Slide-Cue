"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PASS_DAYS, PASS_PRICE, koreanDate } from "@/lib/pass";
import { checkPayment, openPayment, usePass } from "@/lib/passClient";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/Icons";
import frame from "@/components/ui/ConfirmDialog.module.css";
import styles from "./PassDialog.module.css";

interface Props {
  /** Opened because the free feedback is used up, not from 이용권 관리. */
  forFeedback?: boolean;
  onClose: () => void;
}

/** What is bought, then Groble's own window, then the wait until our server has confirmed the payment. */
export function PassDialog({ forFeedback = false, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const pass = usePass();
  const [step, setStep] = useState<"offer" | "waiting" | "done">("offer");
  const [notYet, setNotYet] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.focus(); // not the ✕, which would open with a ring around it
    return () => dialog?.close();
  }, []);

  const check = useCallback(async (asked: boolean) => {
    const paid = await checkPayment().catch(() => false);
    if (paid) setStep("done");
    else if (asked) setNotYet(true);
  }, []);

  // Back from the payment window: look by ourselves first.
  useEffect(() => {
    if (step !== "waiting") return;
    const back = () => void check(false);
    window.addEventListener("focus", back);
    return () => window.removeEventListener("focus", back);
  }, [step, check]);

  const pay = () => {
    openPayment();
    setNotYet(false);
    setStep("waiting");
  };

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={`${frame.dialog} ${styles.dialog}`}
      aria-labelledby="pass-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className={frame.content} aria-live="polite">
        <div className={styles.top}>
          <h2 id="pass-title" className={frame.title}>
            {step === "done"
              ? "이용권을 켰어요"
              : step === "waiting"
                ? "결제를 마치셨나요?"
                : forFeedback
                  ? "피드백을 다시 받으시겠어요?"
                  : `Pro ${PASS_DAYS}일 이용권`}
          </h2>
          <Button variant="ghost" onClick={onClose} aria-label="닫기">
            <CloseIcon width={18} height={18} />
          </Button>
        </div>

        {step === "offer" && (
          <>
            <p className={frame.text}>
              {forFeedback && "무료 1회를 다 썼어요. "}대본을 고칠 때마다 AI 피드백을 다시 받을 수 있어요.
            </p>
            <dl className={styles.bill}>
              <div>
                <dt>이용 기간</dt>
                <dd>결제한 때부터 {PASS_DAYS}일</dd>
              </div>
              <div>
                <dt>자동 결제</dt>
                <dd>없음</dd>
              </div>
              <div>
                <dt>쓸 수 있는 사람</dt>
                <dd>로그인한 한 사람</dd>
              </div>
              <div className={styles.total}>
                <dt>결제 금액</dt>
                <dd>{PASS_PRICE}</dd>
              </div>
            </dl>
            <Button variant="primary" className={styles.wide} onClick={pay}>
              {PASS_PRICE} 결제하기
            </Button>
            <p className={styles.small}>
              결제는 Groble 결제창에서 해요. 결제하기 전에{" "}
              <Link href="/terms" target="_blank">
                이용약관
              </Link>
              을 확인해 주세요.
            </p>
          </>
        )}

        {step === "waiting" && (
          <>
            <p className={frame.text}>새로 열린 Groble 결제창에서 결제한 뒤 돌아와 주세요. 확인되면 이용권을 바로 켜요.</p>
            {notYet && (
              <p className={styles.notYet} role="alert">
                아직 결제가 확인되지 않았어요. 잠시 뒤 다시 확인해 주세요.
              </p>
            )}
            <div className={frame.actions}>
              <Button variant="soft" onClick={pay}>
                결제창 다시 열기
              </Button>
              <Button variant="accept" onClick={() => void check(true)}>
                결제 확인하기
              </Button>
            </div>
          </>
        )}

        {step === "done" && (
          <>
            <p className={frame.text}>
              {pass.endsAt !== null && `${koreanDate(pass.endsAt)}까지 `}대본을 고칠 때마다 AI 피드백을 받을 수 있어요.
            </p>
            <div className={frame.actions}>
              <Button variant="accept" onClick={onClose}>
                확인
              </Button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

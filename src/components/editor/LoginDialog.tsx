"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/authClient";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/Icons";
import frame from "@/components/ui/ConfirmDialog.module.css";
import styles from "./LoginDialog.module.css";

interface Props {
  /** Where they were; they come back here, with the upload open. */
  backTo: string;
  /** Google sent them back without a login. */
  failed: boolean;
  /** Asked because of an upload: that goes on after the login. Otherwise they only log in. */
  forUpload: boolean;
  onClose: () => void;
}

/** Opens when someone uploads their own PDF (PRD §4.6), or presses 로그인하기 in the sidebar. */
export function LoginDialog({ backTo, failed: failedBefore, forUpload, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(failedBefore);
  // One request per login: a second press while Google opens changes the state cookie, and the first login is refused.
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.focus(); // not the ✕, which would open with a ring around it
    return () => dialog?.close();
  }, []);

  // Back from Google with the browser button: the page returns as it was left, so the button must work again.
  useEffect(() => {
    const back = () => setLeaving(false);
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const signIn = async () => {
    const back = (query: string) => `${backTo}${backTo.includes("?") ? "&" : "?"}${query}`;
    setFailed(false);
    setLeaving(true);
    const { error } = await authClient.signIn
      .social({
        provider: "google",
        callbackURL: forUpload ? back("new=deck") : backTo,
        errorCallbackURL: forUpload ? backTo : back("login=only"),
      })
      .catch(() => ({ error: true })); // no connection
    if (error) {
      setFailed(true);
      setLeaving(false);
    }
  };

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={`${frame.dialog} ${styles.dialog}`}
      aria-labelledby="login-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={frame.content}>
        <div className={styles.top}>
          <h2 id="login-title" className={frame.title}>
            {forUpload ? "로그인하고 PDF 올리기" : "로그인하기"}
          </h2>
          <Button variant="ghost" onClick={onClose} aria-label="닫기">
            <CloseIcon width={18} height={18} />
          </Button>
        </div>
        <p className={styles.text}>발표 자료와 대본은 로그인해도 이 브라우저에만 저장돼요.</p>
        <button type="button" className={styles.google} disabled={leaving} onClick={() => void signIn()}>
          <GoogleLogo />
          {leaving ? "Google로 이동하고 있어요" : "Google로 계속하기"}
        </button>
        {failed && (
          <p className={styles.failed} role="alert">
            로그인하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        <p className={styles.terms}>
          계속하면 <Link href="/terms" target="_blank">이용약관</Link>과{" "}
          <Link href="/privacy" target="_blank">개인정보 처리방침</Link>에 동의하게 돼요.
        </p>
      </div>
    </dialog>
  );
}

/** Google's own mark, in the colours its sign-in rules ask for. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

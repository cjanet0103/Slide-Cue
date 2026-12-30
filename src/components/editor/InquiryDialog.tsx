"use client";

import { useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/db";
import { INQUIRY_TYPES, MAX_INQUIRY_FILES, MAX_INQUIRY_LETTERS, type InquiryProblem } from "@/lib/inquiry";
import { sendInquiry } from "@/lib/inquiryClient";
import { byRecent } from "@/lib/library";
import { LoadingStar } from "@/components/brand/LoadingStar";
import { Button } from "@/components/ui/Button";
import { CloseIcon, UploadIcon } from "@/components/ui/Icons";
import { Preview } from "./CriteriaField";
import files_ from "./CriteriaField.module.css";
import styles from "./InquiryDialog.module.css";
import dialog from "./ProjectInfoDialog.module.css";

const PROBLEMS: Record<InquiryProblem, string> = {
  login: "로그인이 풀렸어요. 다시 로그인한 뒤 보내 주세요.",
  many: "오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.",
  files: "첨부한 파일이 너무 커요. 몇 개를 빼고 다시 보내 주세요.",
  failed: "보내지 못했어요. 쓴 내용은 그대로 있으니 다시 시도해 주세요.",
};

/** 피드백 남기기 (SEEUN, 2026-12-31, after UnivAI): the presenter writes to us. Only from the account menu, so signed in. */
export function InquiryDialog({ projects, email, onClose }: { projects: Project[]; email?: string; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [talk, setTalk] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<"writing" | "sending" | "sent">("writing");

  const blank = !message.trim() && files.length === 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.isComposing && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const add = (picked: File[]) => {
    const fit = picked.filter((f) => INQUIRY_TYPES.includes(f.type));
    setProblem(
      fit.length < picked.length
        ? "이미지와 PDF만 첨부할 수 있어요."
        : files.length + fit.length > MAX_INQUIRY_FILES
          ? `${MAX_INQUIRY_FILES}개까지 첨부할 수 있어요.`
          : null,
    );
    setFiles([...files, ...fit].slice(0, MAX_INQUIRY_FILES));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || state !== "writing") return;
    setState("sending");
    setProblem(null);
    const failed = await sendInquiry(message, projects.find((p) => p.id === talk)?.name ?? "", files);
    setState(failed ? "writing" : "sent");
    if (failed) setProblem(PROBLEMS[failed]);
  };

  if (state === "sent")
    return (
      <div className={dialog.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className={`${dialog.dialog} ${styles.sent}`} role="dialog" aria-modal="true" aria-labelledby="inquiry-sent">
          <h2 id="inquiry-sent" className={dialog.title}>
            잘 받았어요, 고마워요
          </h2>
          <p className={styles.lead}>꼼꼼히 읽고 SlideCue를 고치는 데 쓸게요.</p>
          <Button variant="primary" onClick={onClose} autoFocus>
            닫기
          </Button>
        </div>
      </div>
    );

  return (
    <div
      className={dialog.overlay}
      // A file let go beside the zone must not open in place of the app.
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      // A slip of the mouse must not throw away what is written.
      onMouseDown={(e) => e.target === e.currentTarget && blank && onClose()}
    >
      <form
        className={dialog.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inquiry-title"
        onSubmit={submit}
        onPaste={(e) => {
          if (!e.clipboardData.files.length || e.clipboardData.getData("text")) return;
          e.preventDefault();
          add([...e.clipboardData.files]);
        }}
      >
        <header className={dialog.header}>
          <h2 id="inquiry-title" className={dialog.title}>
            피드백 남기기
          </h2>
          <button type="button" className={dialog.close} onClick={onClose} aria-label="닫기">
            ×
          </button>
        </header>

        <div className={dialog.body}>
          <p className={styles.lead}>불편한 점이나 바라는 점을 편하게 적어 주세요.</p>

          <label className={dialog.field}>
            <span className={dialog.label}>
              관련 발표 <small>(선택)</small>
            </span>
            <select className={`${dialog.input} ${styles.select}`} value={talk} onChange={(e) => setTalk(e.target.value)}>
              <option value="">선택 안 함</option>
              {[...projects].sort(byRecent).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {talk && <span className={styles.note}>발표 이름만 보내요. PDF와 대본은 보내지 않아요.</span>}
          </label>

          <label className={dialog.field}>
            <span className={dialog.label}>내용</span>
            <textarea
              className={`${dialog.input} ${styles.message}`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="예: 연습을 끝냈는데 결과가 보이지 않아요"
              maxLength={MAX_INQUIRY_LETTERS}
              required
              autoFocus
            />
          </label>

          <div className={dialog.field}>
            <span className={dialog.label}>
              첨부 파일 <small>(선택)</small>
            </span>
            {files.length > 0 && (
              <ul className={files_.files}>
                {files.map((file, i) => (
                  <li key={i} className={files_.file}>
                    <Preview file={file} />
                    <button
                      type="button"
                      className={files_.remove}
                      aria-label={`첨부 파일 ${i + 1} 빼기`}
                      onClick={() => {
                        setProblem(null);
                        setFiles(files.filter((f) => f !== file));
                      }}
                    >
                      <CloseIcon width={12} height={12} strokeWidth={2.4} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {files.length < MAX_INQUIRY_FILES && (
              <button
                type="button"
                className={`${styles.zone} ${over ? styles.over : ""}`}
                onClick={() => input.current?.click()}
                onDragEnter={() => setOver(true)}
                onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
                onDrop={(e) => {
                  setOver(false);
                  if (e.dataTransfer.files.length) add([...e.dataTransfer.files]);
                }}
              >
                <UploadIcon width={18} height={18} />
                화면 캡처나 파일을 올려 주세요
              </button>
            )}
            <span className={styles.note}>이미지와 PDF를 {MAX_INQUIRY_FILES}개까지, 모두 합쳐 4MB까지 보낼 수 있어요.</span>
            <input
              ref={input}
              type="file"
              accept={INQUIRY_TYPES.join(",")}
              multiple
              hidden
              aria-label="첨부 파일 선택"
              onChange={(e) => {
                add([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
          </div>

          {email && <p className={styles.note}>답을 드릴 일이 있으면 {email}로 보낼게요.</p>}
        </div>

        {problem && (
          <p className={dialog.error} role="alert">
            {problem}
          </p>
        )}

        <footer className={dialog.footer}>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={!message.trim() || state === "sending"}>
            {state === "sending" ? (
              <span className={styles.sending}>
                <LoadingStar />
                보내는 중
              </span>
            ) : (
              "보내기"
            )}
          </Button>
        </footer>
      </form>
    </div>
  );
}

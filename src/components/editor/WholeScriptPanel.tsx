"use client";

import { useEffect, useRef, useState } from "react";
import { savePastedScript, saveScriptDraft, type ScriptDraft } from "@/lib/db";
import { getPageTexts, type PDFDocumentProxy } from "@/lib/pdf";
import { composeWholeScript, splitWholeScript } from "@/lib/scriptAlign";
import { Button } from "@/components/ui/Button";
import { DraftReview, type DraftReviewProps } from "./DraftReview";
import styles from "./WholeScriptPanel.module.css";

const PLACEHOLDER = [
  "대본 전체를 붙여 넣어 주세요.",
  "",
  "슬라이드 번호([1], 1번)나 / 로 구분하면 더 정확하게 나뉘어요.",
].join("\n");

interface Props extends Omit<DraftReviewProps, "value" | "error" | "onChange" | "onBack"> {
  doc: PDFDocumentProxy | null;
  /** The PDF can't be opened: divide without its text. */
  docFailed: boolean;
  /** The script as it is now: one text per slide. */
  slides: string[];
  /** The unconfirmed draft kept on this device. */
  saved: ScriptDraft | undefined;
  /** Text in the paste box. */
  pasted: string;
  onPastedChange: (text: string) => void;
}

/**
 * Before there is a script: one box for the whole talk. Pasting changes nothing by itself;
 * 나누기 divides it over the slides as a draft, where sentences are moved or edited,
 * and only 완료 makes it the script (PRD 6단계).
 */
export function WholeScriptPanel(props: Props) {
  const { projectId, doc, docFailed, slides, saved, pasted: text, onPastedChange } = props;
  // undefined = untouched here, so the saved one counts; null = back to the paste box.
  const [edited, setEdited] = useState<ScriptDraft | null | undefined>(undefined);
  const draft = edited === undefined ? saved : edited;
  /** Text to divide once the PDF is open. */
  const [waiting, setWaiting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const change = (next: ScriptDraft | null) => {
    setEdited(next);
    saveScriptDraft(projectId, next ?? undefined)
      .then(() => setError(null))
      .catch(() => setError("저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요."));
  };
  const type = (next: string) => {
    onPastedChange(next);
    savePastedScript(projectId, next).catch(() => setError("저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요."));
  };
  const divided = useRef(change);
  useEffect(() => {
    divided.current = change;
  });

  const pageCount = slides.length;
  useEffect(() => {
    if (waiting === null || (!doc && !docFailed)) return;
    let stale = false;
    void (doc ? getPageTexts(doc) : Promise.resolve([])).then((texts) => {
      if (stale) return;
      const pages = Array.from({ length: pageCount }, (_, i) => texts[i] ?? "");
      const { slides: parts, unsure, method } = splitWholeScript(waiting, pages);
      divided.current({ slides: parts, unsure, byOrder: method === "order" });
      setWaiting(null);
    });
    return () => {
      stale = true;
    };
  }, [waiting, doc, docFailed, pageCount]);

  if (draft)
    return (
      <DraftReview
        {...props}
        value={draft}
        error={error}
        onChange={change}
        onBack={() => {
          // As it was pasted; if moved or edited since, slides are parted by "/" so nothing is lost.
          if (draft.touched || draft.byHand || !text) type(composeWholeScript(draft.slides));
          change(null);
        }}
      />
    );

  return (
    <div className={styles.panel}>
      <div className={styles.body}>
        <textarea
          className={styles.rawInput}
          value={text}
          onChange={(e) => type(e.target.value)}
          readOnly={waiting !== null}
          placeholder={PLACEHOLDER}
          aria-label="전체 대본"
          autoFocus
        />
      </div>
      {error && <p className={styles.error}>{error}</p>}
      <footer className={styles.footer}>
        {text.trim() ? (
          <>
            <p className={styles.ask}>슬라이드 {pageCount}장에 맞춰 나눌까요?</p>
            <Button variant="primary" onClick={() => setWaiting(text)} disabled={waiting !== null}>
              {waiting !== null ? "나누는 중…" : "나누기"}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => change({ slides: slides.map(() => ""), unsure: [], byHand: true })}>
            슬라이드마다 직접 쓰기
          </Button>
        )}
      </footer>
    </div>
  );
}

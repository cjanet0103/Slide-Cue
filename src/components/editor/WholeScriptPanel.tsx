"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { savePastedScript, saveScriptDraft, type ScriptDraft } from "@/lib/db";
import { getPageTexts, type PDFDocumentProxy } from "@/lib/pdf";
import { composeWholeScript, splitWholeScript } from "@/lib/scriptAlign";
import { Button } from "@/components/ui/Button";
import { ChevronDownIcon } from "@/components/ui/Icons";
import { DraftReview, type DraftReviewProps } from "./DraftReview";
import styles from "./WholeScriptPanel.module.css";

const PLACEHOLDER = "대본을 그대로 붙여 넣어 주세요.\n\n슬라이드 번호([1], 1번)나 / 로 구분하면 더 정확하게 나뉘어요.";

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
  const pageCount = slides.length;
  /** Slides to divide over, first and last; null = all of them, not asked yet. */
  const [range, setRange] = useState<[number, number] | null>(null);
  const [first, last] = range ?? [0, pageCount - 1];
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

  useEffect(() => {
    if (waiting === null || (!doc && !docFailed)) return;
    let stale = false;
    void (doc ? getPageTexts(doc) : Promise.resolve([])).then((texts) => {
      if (stale) return;
      const pages = Array.from({ length: pageCount }, (_, i) => texts[i] ?? "");
      const { slides: parts, method } = splitWholeScript(waiting, pages, first, last);
      divided.current({ slides: parts, byOrder: method === "order" });
      setWaiting(null);
    });
    return () => {
      stale = true;
    };
  }, [waiting, doc, docFailed, pageCount, first, last]);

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

  const heading = <h2 className={styles.heading}>전체 대본 넣기</h2>;
  return (
    <div className={styles.panel}>
      {props.barSlot ? createPortal(heading, props.barSlot) : <div className={styles.barRow}>{heading}</div>}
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
            {range ? (
              <div className={styles.ask}>
                <span className={styles.edge}>
                  <SlideSelect label="첫 슬라이드" value={first} from={0} to={pageCount - 1} titles={props.titles} onChange={(i) => setRange([i, Math.max(i, last)])} />
                  부터
                </span>
                <span className={styles.edge}>
                  <SlideSelect label="마지막 슬라이드" value={last} from={first} to={pageCount - 1} titles={props.titles} onChange={(i) => setRange([first, i])} />
                  까지 나눌까요?
                </span>
              </div>
            ) : (
              <p className={styles.ask}>슬라이드 {pageCount}장에 맞춰 나눌까요?</p>
            )}
            <div className={styles.answers}>
              {!range && pageCount > 1 && (
                <Button variant="ghost" onClick={() => setRange([0, pageCount - 1])} disabled={waiting !== null}>
                  아니요
                </Button>
              )}
              <Button variant="primary" onClick={() => setWaiting(text)} disabled={waiting !== null}>
                {waiting !== null ? "나누는 중…" : "나누기"}
              </Button>
            </div>
          </>
        ) : (
          <Button variant="ghost" onClick={() => change({ slides: slides.map(() => ""), byHand: true })}>
            슬라이드마다 직접 쓰기
          </Button>
        )}
      </footer>
    </div>
  );
}

function SlideSelect(props: { label: string; value: number; from: number; to: number; titles: string[]; onChange: (index: number) => void }) {
  const { label, value, from, to, titles, onChange } = props;
  return (
    <span className={styles.select}>
      {value + 1}번
      <ChevronDownIcon width={16} height={16} />
      {/* Laid over the number: the list shows titles too, the closed box only the number */}
      <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((i) => (
          <option key={i} value={i}>
            {i + 1}번 {titles[i]}
          </option>
        ))}
      </select>
    </span>
  );
}

"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { saveSlideScript } from "@/lib/db";
import { TrackedScript, WaitingScript } from "./TrackedScript";
import type { WordingSuggestion } from "@/lib/refine";
import { PencilIcon } from "@/components/ui/Icons";
import styles from "./Workspace.module.css";

type SaveState = "idle" | "saving" | "saved" | "error";

interface Props {
  projectId: string;
  index: number;
  initialText: string;
  /** Heading: the presenter's own, else the slide's PDF text; "" shows "슬라이드 N". */
  title: string;
  /** The PDF's titles are still being read: show a quiet grey bar instead of "슬라이드 N". */
  titlePending?: boolean;
  active: boolean;
  onFocusSlide: (index: number) => void;
  /** Save a new heading; "" restores the automatic one. */
  onRename: (index: number, title: string) => void;
  /** Locked while rehearsing so the script used by the run doesn't change. */
  readOnly?: boolean;
  /** Live tracking: the phrase being spoken on this slide (null = not tracking here). */
  trackedIndex?: number | null;
  /** While following on another slide: this one was already spoken ("past") or comes later. */
  waiting?: "past" | "next" | null;
  /** Clicking a phrase while tracking corrects the position. */
  onSelectSegment?: (index: number) => void;
  /** Last spoken character in the tracked phrase (-1 = not started). */
  trackChar?: number;
  /** Settled wordings for this slide (PRD F2): a mint dot after each sentence; none while rehearsing. */
  suggestions?: WordingSuggestion[];
  onAdopt?: (s: WordingSuggestion) => Promise<void>;
  onDismiss?: (s: WordingSuggestion) => Promise<void>;
}

const SAVE_DELAY_MS = 500;

/** One slide's script as a document section: number, heading, then the text. */
export const ScriptCard = forwardRef<HTMLLIElement, Props>(function ScriptCard(
  {
    projectId,
    index,
    initialText,
    title,
    titlePending = false,
    active,
    onFocusSlide,
    onRename,
    readOnly = false,
    trackedIndex = null,
    waiting = null,
    onSelectSegment,
    trackChar = -1,
    suggestions = [],
    onAdopt,
    onDismiss,
  },
  ref,
) {
  const [text, setText] = useState(initialText);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; text: string } | null>(null);

  const save = (value: string) => {
    pending.current = null;
    setSaveState("saving");
    saveSlideScript(projectId, index, value)
      .then(() => setSaveState("saved"))
      .catch(() => setSaveState("error"));
  };

  const onChange = (value: string) => {
    setText(value);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { timer: setTimeout(() => save(value), SAVE_DELAY_MS), text: value };
  };

  // Flush an unsaved edit if the section unmounts (e.g. going back to the list).
  useEffect(() => {
    return () => {
      const p = pending.current;
      if (p) {
        clearTimeout(p.timer);
        saveSlideScript(projectId, index, p.text).catch(() => {});
      }
    };
  }, [projectId, index]);

  const slideNo = index + 1;

  // Script editing: view by default, double-click to edit (like the title).
  const [editingScript, setEditingScript] = useState(false);
  const textBeforeEdit = useRef(text);

  const flushSave = () => {
    const p = pending.current;
    if (p) {
      clearTimeout(p.timer);
      save(p.text);
    }
  };

  const startScript = () => {
    if (readOnly) return;
    textBeforeEdit.current = text;
    setEditingScript(true);
  };

  const finishScript = () => {
    flushSave();
    setEditingScript(false);
  };

  const cancelScript = () => {
    const before = textBeforeEdit.current;
    if (before !== text) {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      setText(before);
      save(before);
    }
    setEditingScript(false);
  };

  const [editingTitle, setEditingTitle] = useState(false);
  // Enter/Escape end editing; the blur that follows must not save again.
  const [openSuggestion, setOpenSuggestion] = useState<number | null>(null);
  const titleDone = useRef(false);

  const startTitle = () => {
    titleDone.current = false;
    setEditingTitle(true);
  };

  const finishTitle = (value: string) => {
    if (titleDone.current) return;
    titleDone.current = true;
    setEditingTitle(false);
    if (value.trim() !== title) onRename(index, value);
  };

  return (
    <li ref={ref} className={`${styles.section} ${active ? styles.sectionActive : ""}`}>
      <span className={styles.sectionNo} aria-hidden="true">
        {String(slideNo).padStart(2, "0")}
      </span>
      <div className={styles.sectionBody}>
        <div className={styles.sectionHead}>
          {editingTitle ? (
            // Pencil appears only while editing; Enter or clicking elsewhere saves and hides it.
            <div className={styles.titleRow}>
              <input
                className={styles.sectionTitleInput}
                defaultValue={title}
                placeholder={`슬라이드 ${slideNo}`}
                autoFocus
                aria-label={`${slideNo}번 슬라이드 제목`}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={(e) => finishTitle(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") finishTitle(e.currentTarget.value);
                  if (e.key === "Escape") {
                    titleDone.current = true;
                    setEditingTitle(false);
                  }
                }}
              />
              <PencilIcon width={16} height={16} className={styles.editingPencil} />
            </div>
          ) : (
            <button
              type="button"
              className={styles.sectionTitle}
              onClick={() => onFocusSlide(index)}
              onDoubleClick={readOnly ? undefined : startTitle}
              title="두 번 클릭하면 제목을 바꿀 수 있어요"
            >
              {title ||
                (titlePending ? (
                  // widths vary a little per slide so the list doesn't look stamped
                  <span
                    className={styles.titlePending}
                    style={{ width: `${130 + ((index * 37) % 100)}px` }}
                    aria-label="제목 불러오는 중"
                  />
                ) : (
                  `슬라이드 ${slideNo}`
                ))}
            </button>
          )}
          <span className={styles.saveState} aria-live="polite">
            {saveState === "saving" && "저장 중…"}
            {saveState === "saved" && "저장됨"}
            {saveState === "error" && <span className={styles.saveError}>저장하지 못했어요</span>}
          </span>
        </div>
        {editingScript ? (
          // Same soft field as editing a title (no pencil here). Clicking elsewhere or
          // Ctrl/⌘+Enter saves; Esc puts back what was there before this edit.
          <div className={styles.scriptEditRow}>
            <label className="visually-hidden" htmlFor={`script-${index}`}>
              {slideNo}번 슬라이드 대본
            </label>
            <textarea
              id={`script-${index}`}
              className={`${styles.textarea} ${styles.textareaEditing}`}
              value={text}
              onChange={(e) => onChange(e.target.value)}
              onFocus={(e) => {
                const end = e.currentTarget.value.length;
                e.currentTarget.setSelectionRange(end, end);
                onFocusSlide(index);
              }}
              onBlur={finishScript}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  cancelScript();
                } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  finishScript();
                }
              }}
              placeholder="대본을 붙여 넣으세요"
              autoFocus
              rows={2}
            />
          </div>
        ) : trackedIndex !== null ? (
          <TrackedScript
            text={text}
            current={trackedIndex}
            charIndex={trackChar}
            onSelect={onSelectSegment}
          />
        ) : waiting ? (
          <WaitingScript text={text} past={waiting === "past"} onSelect={() => onFocusSlide(index)} />
        ) : (
          <div
            className={`${styles.scriptView} ${readOnly ? "" : styles.scriptViewEditable}`}
            role="button"
            tabIndex={0}
            aria-label={`${slideNo}번 슬라이드 대본${readOnly ? "" : ", 두 번 클릭하거나 Enter로 수정"}`}
            title={readOnly ? undefined : "두 번 클릭하면 대본을 고칠 수 있어요"}
            onClick={() => onFocusSlide(index)}
            onDoubleClick={startScript}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                startScript();
              }
            }}
          >
            {text.trim() ? (
              withSuggestionDots(text, readOnly ? [] : suggestions, openSuggestion, setOpenSuggestion)
            ) : (
              <span className={styles.scriptPlaceholder}>{readOnly ? "" : "두 번 클릭해 대본을 붙여 넣으세요"}</span>
            )}
          </div>
        )}
        {!editingScript && trackedIndex === null && !readOnly && openSuggestion !== null && suggestions[openSuggestion] && (
          <SuggestionCard
            suggestion={suggestions[openSuggestion]}
            onAdopt={async () => {
              await onAdopt?.(suggestions[openSuggestion]);
              setOpenSuggestion(null);
            }}
            onDismiss={async () => {
              await onDismiss?.(suggestions[openSuggestion]);
              setOpenSuggestion(null);
            }}
          />
        )}
      </div>
    </li>
  );
});

/** The script text with a small mint dot right after each sentence that has a settled wording. */
function withSuggestionDots(
  text: string,
  suggestions: WordingSuggestion[],
  open: number | null,
  setOpen: (i: number | null) => void,
) {
  if (suggestions.length === 0) return text;
  const parts: React.ReactNode[] = [];
  let rest = text;
  let key = 0;
  // in script order, so each sentence is found after the previous one
  const ordered = suggestions
    .map((sg, i) => ({ sg, i, at: text.indexOf(sg.sentence) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at);
  for (const { sg, i } of ordered) {
    const at = rest.indexOf(sg.sentence);
    if (at < 0) continue;
    const end = at + sg.sentence.length;
    parts.push(rest.slice(0, end));
    parts.push(
      <button
        key={`dot-${key++}`}
        type="button"
        className={`${styles.suggestDot} ${open === i ? styles.suggestDotOpen : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(open === i ? null : i);
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        aria-label="이 문장을 다르게 말한 표현 보기"
        aria-expanded={open === i}
      />,
    );
    rest = rest.slice(end);
  }
  parts.push(rest);
  return parts;
}

/** Under the paragraph: how it was said, and keep it or not. */
function SuggestionCard({
  suggestion,
  onAdopt,
  onDismiss,
}: {
  suggestion: WordingSuggestion;
  onAdopt: () => Promise<void>;
  onDismiss: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.suggestCard} role="group" aria-label="자리 잡은 말투">
      <p className={styles.suggestHead}>
        최근 {suggestion.outOf}번 중 {suggestion.count}번 이렇게 말했어요
      </p>
      <p className={styles.suggestWording}>{suggestion.wording}</p>
      <div className={styles.suggestActions}>
        <button type="button" className={styles.suggestKeep} onClick={run(onDismiss)} disabled={busy}>
          그대로 둘게요
        </button>
        <button type="button" className={styles.suggestApply} onClick={run(onAdopt)} disabled={busy}>
          대본에 반영
        </button>
      </div>
    </div>
  );
}

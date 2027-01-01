"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { saveSlideScript } from "@/lib/db";
import { type Mark } from "@/lib/marks";
import { sentencePerLine } from "@/lib/scriptSegments";
import { ScriptField } from "./ScriptField";
import { ScriptLines, TrackedScript, WaitingScript } from "./TrackedScript";
import { EyeIcon, EyeOffIcon, PencilIcon } from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import tracked from "./TrackedScript.module.css";
import styles from "./Workspace.module.css";

interface Props {
  projectId: string;
  index: number;
  initialText: string;
  /** Bold / italic / underline in it. */
  initialMarks: Mark[];
  /** Heading: the presenter's own, else the slide's PDF text; "" shows "슬라이드 N". */
  title: string;
  /** The PDF's titles are still being read: show a quiet grey bar instead of "슬라이드 N". */
  titlePending?: boolean;
  active: boolean;
  onFocusSlide: (index: number) => void;
  /** Save a new heading; "" restores the automatic one. */
  onRename: (index: number, title: string) => void;
  /** Locked while the rehearsal clock runs; it can be edited while paused. */
  readOnly?: boolean;
  /** This slide's script is open for editing (one at a time, held by Workspace). */
  editing: boolean;
  onEditStart: (index: number) => void;
  /** Editing ended, with this text. */
  onEditEnd: (index: number, text: string) => void;
  /** 대본 가리기: words are covered, to check they are known by heart. */
  covered: boolean;
  onToggleCovered: () => void;
  /** Live tracking: the phrase being spoken on this slide (null = not tracking here). */
  trackedIndex?: number | null;
  /** While following on another slide: this one was already spoken ("past") or comes later. */
  waiting?: "past" | "next" | null;
  /** Clicking a phrase while tracking corrects the position. */
  onSelectSegment?: (index: number) => void;
  /** Last spoken character in the tracked phrase (-1 = not started). */
  trackChar?: number;
}

const SAVE_DELAY_MS = 500;

/** One slide's script as a document section: number, heading, then the text. */
export const ScriptCard = forwardRef<HTMLLIElement, Props>(function ScriptCard(
  {
    projectId,
    index,
    initialText,
    initialMarks,
    title,
    titlePending = false,
    active,
    onFocusSlide,
    onRename,
    readOnly = false,
    editing,
    onEditStart,
    onEditEnd,
    covered,
    onToggleCovered,
    trackedIndex = null,
    waiting = null,
    onSelectSegment,
    trackChar = -1,
  },
  ref,
) {
  const [script, setScript] = useState({ text: initialText, marks: initialMarks });
  const { text, marks } = script;
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; script: typeof script } | null>(null);

  const save = (value: typeof script) => {
    pending.current = null;
    saveSlideScript(projectId, index, value.text, value.marks)
      .then(() => setSaveFailed(false))
      .catch(() => setSaveFailed(true));
  };

  const onChange = (value: typeof script) => {
    setScript(value);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { timer: setTimeout(() => save(value), SAVE_DELAY_MS), script: value };
  };

  // Flush an unsaved edit if the section unmounts (e.g. going back to the list).
  useEffect(() => {
    return () => {
      const p = pending.current;
      if (p) {
        clearTimeout(p.timer);
        saveSlideScript(projectId, index, p.script.text, p.script.marks).catch(() => {});
      }
    };
  }, [projectId, index]);

  const slideNo = index + 1;

  // Script editing: view by default, double-click to edit (like the title).
  const beforeEdit = useRef(script);
  useEffect(() => {
    if (!editing) beforeEdit.current = script;
  }, [editing, script]);

  const flushSave = () => {
    const p = pending.current;
    if (p) {
      clearTimeout(p.timer);
      save(p.script);
    }
  };

  const startScript = () => {
    if (!readOnly) onEditStart(index);
  };

  const finishScript = () => {
    flushSave();
    onEditEnd(index, text);
  };

  const cancelScript = () => {
    const before = beforeEdit.current;
    if (before !== script) {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      setScript(before);
      save(before);
    }
    onEditEnd(index, before.text);
  };

  const [editingTitle, setEditingTitle] = useState(false);
  // Enter/Escape end editing; the blur that follows must not save again.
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

  // Nothing pops up over the script while it is being followed.
  const quiet = readOnly || trackedIndex !== null || !!waiting;
  const editHint = quiet ? undefined : "두 번 클릭하면 대본을 고칠 수 있어요";

  return (
    <li ref={ref} className={`${styles.section} ${active ? styles.sectionActive : ""}`}>
      <span className={styles.sectionNo} aria-hidden="true">
        {String(slideNo).padStart(2, "0")}
      </span>
      <div className={styles.sectionBody}>
        <div className={styles.sectionHead}>
          {editingTitle ? (
            // Enter or clicking elsewhere saves.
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
            </div>
          ) : (
            <button
              type="button"
              className={styles.sectionTitle}
              onClick={() => onFocusSlide(index)}
              onDoubleClick={readOnly ? undefined : startTitle}
              title={quiet ? undefined : "두 번 클릭하면 제목을 바꿀 수 있어요"}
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
            {saveFailed && <span className={styles.saveError}>저장하지 못했어요</span>}
          </span>
          {text.trim() && !editing && (
            <ScriptMenu
              slideNo={slideNo}
              covered={covered}
              onToggleCovered={onToggleCovered}
              onEdit={readOnly ? undefined : startScript}
            />
          )}
        </div>
        {editing ? (
          // Same soft field as editing a title. Clicking elsewhere or
          // Ctrl/⌘+Enter saves; Esc puts back what was there before this edit.
          <ScriptField
            id={`script-${index}`}
            label={`${slideNo}번 슬라이드 대본`}
            text={sentencePerLine(text)}
            marks={marks}
            onChange={(t, m) => onChange({ text: t, marks: m })}
            onFocus={() => onFocusSlide(index)}
            onDone={finishScript}
            onCancel={cancelScript}
          />
        ) : (
          // Double-click is caught here: while paused, the first click can swap what is inside
          // (another slide's script becomes the followed one).
          <div data-script-text className={covered ? tracked.covered : undefined} onDoubleClick={startScript} title={editHint}>
            {trackedIndex !== null ? (
              <TrackedScript
                text={text}
                marks={marks}
                current={trackedIndex}
                charIndex={trackChar}
                onSelect={onSelectSegment}
              />
            ) : waiting ? (
              <div onClick={() => onFocusSlide(index)}>
                <WaitingScript text={text} marks={marks} past={waiting === "past"} />
              </div>
            ) : (
              <div
                className={`${styles.scriptView} ${readOnly ? "" : styles.scriptViewEditable}`}
                role="button"
                tabIndex={0}
                aria-label={`${slideNo}번 슬라이드 대본${readOnly ? "" : ", 두 번 클릭하거나 Enter로 수정"}`}
                onClick={() => onFocusSlide(index)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    startScript();
                  }
                }}
              >
                {text.trim() ? (
                  <ScriptLines text={text} marks={marks} />
                ) : (
                  <span className={styles.scriptPlaceholder}>
                    {readOnly ? "" : "두 번 클릭해 대본을 입력해 주세요"}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
});

/** ⋮ at the right end of the title row: edit this slide's script, or cover it. */
function ScriptMenu({
  slideNo,
  covered,
  onToggleCovered,
  onEdit,
}: {
  slideNo: number;
  covered: boolean;
  onToggleCovered: () => void;
  /** Missing while the script is locked (the rehearsal clock runs). */
  onEdit?: () => void;
}) {
  return (
    <Menu label={`${slideNo}번 슬라이드 대본 메뉴`} className={styles.scriptMenu}>
      {onEdit && (
        <MenuItem icon={<PencilIcon width={16} height={16} />} onClick={onEdit}>
          대본 고치기
        </MenuItem>
      )}
      <MenuItem
        icon={covered ? <EyeIcon width={16} height={16} /> : <EyeOffIcon width={16} height={16} />}
        onClick={onToggleCovered}
      >
        {covered ? "대본 보이기" : "대본 가리기"}
      </MenuItem>
    </Menu>
  );
}

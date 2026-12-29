"use client";

import { useEffect, useRef, useState } from "react";
import { fromRuns, toRuns, type Mark, type MarkStyle, type StyledRun } from "@/lib/marks";
import { breakSentences } from "@/lib/scriptSegments";
import { BoldIcon, ItalicIcon, PencilIcon, UnderlineIcon } from "@/components/ui/Icons";
import { ShortCaret } from "./ShortCaret";
import styles from "./ScriptField.module.css";

export const STYLE_BUTTONS = [
  { style: "bold", label: "굵게", key: "b", Icon: BoldIcon },
  { style: "italic", label: "기울임", key: "i", Icon: ItalicIcon },
  { style: "underline", label: "밑줄", key: "u", Icon: UnderlineIcon },
] as const;
const TAG: Record<MarkStyle, string> = { bold: "b", italic: "i", underline: "u" };
// The gap is measured from the letters; the blue selection reaches about 10px past them.
const TOOLBAR = { width: 116, height: 40, gap: 18 };

interface Props {
  id: string;
  label: string;
  text: string;
  marks: Mark[];
  onChange: (text: string, marks: Mark[]) => void;
  onFocus: () => void;
  /** Focus left, or Ctrl/⌘+Enter. */
  onDone: () => void;
  onCancel: () => void;
}

/**
 * One slide's script while it is being edited: a soft grey field with the
 * pencil beside it, as when editing a title. Selecting text shows 굵게 · 기울임 ·
 * 밑줄 above it. The browser edits the field itself (so typing Korean and undo
 * work as usual); it is read back as plain text + marks after every change.
 */
export function ScriptField({ id, label, text, marks, onChange, onFocus, onDone, onCancel }: Props) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [toolbar, setToolbar] = useState<{ left: number; top: number; on: MarkStyle[] } | null>(null);
  // Only the first text is drawn from here; after that the field holds its own.
  const first = useRef({ text, marks });

  useEffect(() => {
    const field = fieldRef.current;
    const row = rowRef.current;
    if (!field || !row) return;
    fillField(field, first.current.text, first.current.marks);
    field.focus();
    getSelection()?.selectAllChildren(field);
    getSelection()?.collapseToEnd();

    // The buttons appear once the selection is made, not while it is being dragged.
    let dragging = false;
    const place = () => {
      const sel = getSelection();
      const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
      if (dragging || !range || range.collapsed || !field.contains(range.commonAncestorContainer)) {
        setToolbar(null);
        return;
      }
      const all = range.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      const above = all.top - TOOLBAR.height - TOOLBAR.gap;
      const paneTop = field.closest("[data-script-scroll]")?.getBoundingClientRect().top ?? 0;
      // Under the words when there is no room above them.
      const below = above < paneTop;
      // Centred on the selected part of the line it sits next to.
      const line = [...range.getClientRects()].filter((r) =>
        below ? r.bottom > all.bottom - r.height / 2 : r.top < all.top + r.height / 2,
      );
      const from = Math.min(...line.map((r) => r.left));
      const to = Math.max(...line.map((r) => r.right));
      setToolbar({
        left: Math.max(-10, Math.min((from + to - TOOLBAR.width) / 2 - box.left, box.width - TOOLBAR.width)),
        top: (below ? all.bottom + TOOLBAR.gap : above) - box.top,
        on: STYLE_BUTTONS.map((b) => b.style).filter((s) => document.queryCommandState(s)),
      });
    };
    const onDown = () => {
      dragging = true;
      setToolbar(null);
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      place();
    };
    field.addEventListener("beforeinput", lineBreakOnEnter);
    field.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    document.addEventListener("selectionchange", place);
    return () => {
      field.removeEventListener("beforeinput", lineBreakOnEnter);
      field.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      document.removeEventListener("selectionchange", place);
    };
  }, []);

  const toggle = (style: MarkStyle) => {
    document.execCommand(style);
    setToolbar((t) => t && { ...t, on: STYLE_BUTTONS.map((b) => b.style).filter((s) => document.queryCommandState(s)) });
  };

  return (
    <div className={styles.row} ref={rowRef}>
      <div
        ref={fieldRef}
        id={id}
        className={styles.field}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        data-placeholder={text ? undefined : "대본을 입력해 주세요"}
        onInput={(e) => {
          const next = readField(e.currentTarget);
          onChange(next.text, next.marks);
        }}
        onFocus={onFocus}
        onBlur={onDone}
        onPaste={pasteLetters}
        onDrop={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          const command = e.ctrlKey || e.metaKey;
          const button = STYLE_BUTTONS.find((b) => b.key === e.key.toLowerCase());
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          } else if (command && e.key === "Enter") {
            e.preventDefault();
            onDone();
          } else if (command && !e.shiftKey && !e.altKey && button) {
            e.preventDefault();
            toggle(button.style);
          }
        }}
      />
      <ShortCaret fieldRef={fieldRef} />
      <PencilIcon width={16} height={16} className={styles.pencil} />
      {toolbar && (
        <div
          className={styles.toolbar}
          style={{ left: toolbar.left, top: toolbar.top, width: TOOLBAR.width, height: TOOLBAR.height }}
          role="toolbar"
          aria-label="글자 모양"
          // Keeps the selection (and the field open) while a button is pressed.
          onMouseDown={(e) => e.preventDefault()}
        >
          {STYLE_BUTTONS.map(({ style, label: name, Icon }) => (
            <button
              key={style}
              type="button"
              tabIndex={-1}
              aria-label={name}
              aria-pressed={toolbar.on.includes(style)}
              onClick={() => toggle(style)}
            >
              <Icon width={18} height={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Enter adds a line break, not a new block, so the text stays one simple flow. */
export function lineBreakOnEnter(e: InputEvent) {
  if (e.inputType !== "insertParagraph") return;
  e.preventDefault();
  document.execCommand("insertLineBreak");
}

/** Letters only (colours and sizes from other apps stay behind), one sentence per line. */
export function pasteLetters(e: React.ClipboardEvent) {
  e.preventDefault();
  const plain = document.createElement("div");
  plain.textContent = breakSentences(e.clipboardData.getData("text/plain"));
  document.execCommand("insertHTML", false, plain.innerHTML.replace(/\n/g, "<br>"));
}

export function fillField(field: HTMLElement, text: string, marks: Mark[]) {
  field.replaceChildren(
    ...toRuns(text, marks).map((run) =>
      run.styles.reduce<Node>((inner, style) => {
        const el = document.createElement(TAG[style]);
        el.append(inner);
        return el;
      }, document.createTextNode(run.text)),
    ),
  );
  // A line break at the very end only shows when something follows it.
  if (text.endsWith("\n")) field.append(document.createElement("br"));
}

/** The field's content as plain text and marks. */
export function readField(field: HTMLElement): { text: string; marks: Mark[] } {
  const runs: StyledRun[] = [];
  const walk = (node: Node, underlined: boolean) => {
    for (const child of node.childNodes) {
      if (child instanceof Text) {
        const css = getComputedStyle(node as Element);
        const run: StyledRun = { text: child.data.replace(/\u00a0/g, " "), styles: [] };
        if (Number(css.fontWeight) >= 600) run.styles.push("bold");
        if (css.fontStyle !== "normal") run.styles.push("italic");
        if (underlined) run.styles.push("underline");
        runs.push(run);
      } else if (child instanceof HTMLBRElement) {
        runs.push({ text: "\n", styles: [] });
      } else if (child instanceof HTMLElement) {
        walk(child, underlined || getComputedStyle(child).textDecorationLine.includes("underline"));
      }
    }
  };
  walk(field, false);
  // The field ends with one extra line break whenever its last line is empty (see fill).
  const last = runs[runs.length - 1];
  if (last?.text.endsWith("\n")) last.text = last.text.slice(0, -1);
  return { text: runs.map((r) => r.text).join(""), marks: fromRuns(runs) };
}

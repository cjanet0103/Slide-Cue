"use client";

import { useEffect, useRef, useState } from "react";
import { fromRuns, toRuns, type Mark, type MarkStyle, type StyledRun } from "@/lib/marks";
import { breakSentences } from "@/lib/scriptSegments";
import { BoldIcon, ItalicIcon, UnderlineIcon } from "@/components/ui/Icons";
import { ShortCaret } from "./ShortCaret";
import { textBreaks } from "./useLineBreaks";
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
    // Opened on the same screen lines as it was read.
    fillField(field, first.current.text, first.current.marks, textBreaks(field, first.current.text, first.current.marks));
    field.focus({ preventScroll: true }); // the script stays where it was read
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
    field.addEventListener("beforeinput", editAtSoftBreak);
    field.addEventListener("beforeinput", lineBreakOnEnter);
    field.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    document.addEventListener("selectionchange", place);
    return () => {
      field.removeEventListener("beforeinput", editAtSoftBreak);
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
          if (!(e.nativeEvent as InputEvent).isComposing) dropFullBreaks(e.currentTarget);
          const next = readField(e.currentTarget);
          onChange(next.text, next.marks);
        }}
        onFocus={onFocus}
        onBlur={onDone}
        onCompositionEnd={(e) => dropFullBreaks(e.currentTarget)}
        onCopy={copyLetters}
        onCut={(e) => {
          copyLetters(e);
          document.execCommand("delete");
        }}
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

/** `softBreaks`: where only the screen line ends, not the presenter's own line (string indexes). */
export function fillField(field: HTMLElement, text: string, marks: Mark[], softBreaks: number[] = []) {
  let at = 0;
  const nodes = toRuns(text, marks).flatMap((run) => {
    const start = at;
    at += run.text.length;
    const cuts = [start, ...softBreaks.filter((b) => b > start && b < at), at];
    return cuts.slice(1).flatMap((to, i) => {
      const piece = run.styles.reduce<Node>((inner, style) => {
        const el = document.createElement(TAG[style]);
        el.append(inner);
        return el;
      }, document.createTextNode(text.slice(cuts[i], to)));
      return softBreaks.includes(to) ? [piece, softBreak()] : [piece];
    });
  });
  field.replaceChildren(...nodes);
  // A line break at the very end only shows when something follows it.
  if (text.endsWith("\n")) field.append(document.createElement("br"));
}

/** Ends a screen line without being part of the script. */
function softBreak() {
  const br = document.createElement("br");
  br.dataset.soft = "";
  return br;
}
const isSoft = (node: Node | null): node is HTMLBRElement => node instanceof HTMLBRElement && node.dataset.soft !== undefined;

/** The text before a soft break and the text after it. */
function aroundSoftBreak(field: HTMLElement, br: HTMLBRElement): [Text | null, Text | null] {
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  let before: Text | null = null;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.length) continue;
    if (br.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) return [before, node];
    before = node;
  }
  return [before, null];
}

/**
 * At a soft break the keys do what they would in the text: Enter there makes it a real line
 * break, and Backspace or Delete take away the space at the end of the line, not nothing.
 */
function editAtSoftBreak(e: InputEvent) {
  const field = e.currentTarget as HTMLElement;
  const enter = e.inputType === "insertParagraph" || e.inputType === "insertLineBreak";
  const back = e.inputType === "deleteContentBackward";
  const forward = e.inputType === "deleteContentForward";
  const sel = getSelection();
  if (!(enter || back || forward) || e.isComposing || !sel?.isCollapsed || !sel.rangeCount) return;
  const caret = sel.getRangeAt(0);
  for (const br of field.querySelectorAll<HTMLBRElement>("br[data-soft]")) {
    const [before, after] = aroundSoftBreak(field, br);
    if (!before || !after || !/\s$/.test(before.data)) continue;
    // From the space at the line's end to the first letter of the next line.
    const gap = document.createRange();
    gap.setStart(before, before.length - 1);
    gap.setEnd(after, 0);
    const from = gap.comparePoint(caret.startContainer, caret.startOffset);
    if (from !== 0) continue;
    const atStart = caret.compareBoundaryPoints(Range.START_TO_START, gap) === 0;
    // Deleting the last letter of this line is not our business, nor the first of the next one.
    const afterBreak = br.compareDocumentPosition(caret.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING;
    if ((back && !afterBreak) || (forward && afterBreak)) continue;
    e.preventDefault();
    e.stopImmediatePropagation();
    sel.removeAllRanges();
    if (enter && atStart) {
      sel.addRange(gap);
    } else {
      if (enter) gap.setStart(before, before.length);
      sel.addRange(gap);
    }
    document.execCommand(enter ? "insertLineBreak" : "delete");
    return;
  }
}

/** A line that outgrew the pane wraps by itself; its soft break would leave a stub, so it goes. */
function dropFullBreaks(field: HTMLElement) {
  const step = parseFloat(getComputedStyle(field).lineHeight);
  let from: Node | null = null;
  for (const br of field.querySelectorAll("br")) {
    const line = document.createRange();
    if (from) line.setStartAfter(from);
    else line.setStart(field, 0);
    line.setEndBefore(br);
    const rects = [...line.getClientRects()].filter((r) => r.width > 0);
    const wrapped = rects.length > 0 && Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.bottom)) > step / 2;
    if (wrapped && isSoft(br)) br.remove();
    else from = br;
  }
}

/** Copies the script's own text: the ends of screen lines are not line breaks. */
function copyLetters(e: React.ClipboardEvent) {
  const sel = getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return;
  const picked = document.createElement("div");
  picked.append(sel.getRangeAt(0).cloneContents());
  for (const br of picked.querySelectorAll("br")) br.replaceWith(isSoft(br) ? "" : "\n");
  e.preventDefault();
  e.clipboardData.setData("text/plain", picked.textContent ?? "");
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
      } else if (isSoft(child)) {
        continue;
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

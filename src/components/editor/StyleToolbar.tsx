"use client";

import { useEffect, useState, type RefObject } from "react";
import type { MarkStyle } from "@/lib/marks";
import { BoldIcon, ItalicIcon, UnderlineIcon } from "@/components/ui/Icons";
import styles from "./StyleToolbar.module.css";

export const STYLE_BUTTONS = [
  { style: "bold", label: "굵게", key: "b", Icon: BoldIcon },
  { style: "italic", label: "기울임", key: "i", Icon: ItalicIcon },
  { style: "underline", label: "밑줄", key: "u", Icon: UnderlineIcon },
] as const;
// The gap is measured from the letters; the blue selection reaches about 10px past them.
const TOOLBAR = { width: 116, height: 40, gap: 18 };

/**
 * 굵게 · 기울임 · 밑줄 above the words selected in a script field, in the draft as in the script itself.
 * Stands beside the field, inside the same positioned box.
 */
export function StyleToolbar({ fieldRef }: { fieldRef: RefObject<HTMLElement | null> }) {
  const [toolbar, setToolbar] = useState<{ left: number; top: number; on: MarkStyle[] } | null>(null);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    // The buttons appear once the selection is made, not while it is being dragged.
    let dragging = false;
    const place = () => {
      const sel = getSelection();
      const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
      const box = field.offsetParent?.getBoundingClientRect();
      if (dragging || !box || !range || range.collapsed || document.activeElement !== field || !field.contains(range.commonAncestorContainer)) {
        setToolbar(null);
        return;
      }
      const all = range.getBoundingClientRect();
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
    field.addEventListener("pointerdown", onDown);
    field.addEventListener("input", place); // a style put on or taken off
    field.addEventListener("blur", place);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    document.addEventListener("selectionchange", place);
    return () => {
      field.removeEventListener("pointerdown", onDown);
      field.removeEventListener("input", place);
      field.removeEventListener("blur", place);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      document.removeEventListener("selectionchange", place);
    };
  }, [fieldRef]);

  if (!toolbar) return null;
  return (
    <div
      className={styles.toolbar}
      style={{ left: toolbar.left, top: toolbar.top, width: TOOLBAR.width, height: TOOLBAR.height }}
      role="toolbar"
      aria-label="글자 모양"
      // Keeps the selection (and the field open) while a button is pressed.
      onMouseDown={(e) => e.preventDefault()}
    >
      {STYLE_BUTTONS.map(({ style, label, Icon }) => (
        <button
          key={style}
          type="button"
          tabIndex={-1}
          aria-label={label}
          aria-pressed={toolbar.on.includes(style)}
          onClick={() => document.execCommand(style)}
        >
          <Icon width={18} height={18} />
        </button>
      ))}
    </div>
  );
}

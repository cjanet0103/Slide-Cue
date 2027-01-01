"use client";

import { useEffect, useRef, type RefObject } from "react";
import styles from "./ShortCaret.module.css";

/** The letters' own height: 22px at 18px, 20px at 16px. */
export const letterHeight = (field: HTMLElement) => Math.round(parseFloat(getComputedStyle(field).fontSize) * 1.22);

/**
 * Safari stretches the cursor from the line above down to this one, twice as tall as the
 * letters with our wide line step. There its own cursor is hidden and this one drawn instead;
 * other browsers draw it as tall as the letters and keep theirs.
 * Stands beside the field, inside the same positioned box.
 */
export function ShortCaret({ fieldRef }: { fieldRef: RefObject<HTMLElement | null> }) {
  const own = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const field = fieldRef.current;
    const caret = own.current;
    if (!field || !caret || !navigator.vendor.startsWith("Apple")) return;
    field.style.caretColor = "transparent";

    const place = () => {
      const sel = getSelection();
      const here = document.activeElement === field && sel?.isCollapsed && sel.anchorNode && field.contains(sel.anchorNode);
      const spot = here ? caretSpot(field, sel.anchorNode!, sel.anchorOffset) : null;
      caret.hidden = !spot;
      if (!spot) return;
      const height = letterHeight(field);
      caret.style.height = `${height}px`;
      const box = caret.offsetParent!.getBoundingClientRect();
      caret.style.left = `${spot.x - box.left}px`;
      caret.style.top = `${spot.bottom - height - box.top}px`;
      // Starts over, so the cursor is seen while typing.
      for (const blink of caret.getAnimations()) blink.currentTime = 0;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(field);
    document.addEventListener("selectionchange", place);
    field.addEventListener("input", place);
    field.addEventListener("focus", place);
    field.addEventListener("blur", place);
    return () => {
      resized.disconnect();
      document.removeEventListener("selectionchange", place);
      field.removeEventListener("input", place);
      field.removeEventListener("focus", place);
      field.removeEventListener("blur", place);
      field.style.caretColor = "";
    };
  }, [fieldRef]);

  return <span ref={own} className={styles.caret} hidden aria-hidden="true" />;
}

/** Where the cursor stands: its left edge and the bottom of the letters on its line. */
function caretSpot(field: HTMLElement, node: Node, offset: number): { x: number; bottom: number } | null {
  const range = document.createRange();
  const edge = (r: DOMRect | undefined, side: "left" | "right") => (r?.height ? { x: r[side], bottom: r.bottom } : null);
  if (node instanceof Text && offset > 0 && node.data[offset - 1] !== "\n") {
    range.setStart(node, offset - 1);
    range.setEnd(node, offset);
    const rects = range.getClientRects();
    const before = edge(rects[rects.length - 1], "right");
    if (before && offset < node.length && node.data[offset] !== "\n") {
      // Where a long sentence goes on: at the start of the new line, not after the last word.
      range.setStart(node, offset);
      range.setEnd(node, offset + 1);
      const next = range.getClientRects();
      const after = edge(next[next.length - 1], "left");
      if (after && after.bottom > before.bottom + letterHeight(field) / 2) return after;
    }
    return before;
  }
  // At the start of a line: the letter or the line break that follows.
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let next: Node | null = node instanceof Text ? node : (node.childNodes[offset] ?? null);
  if (node instanceof Text && offset < node.length) {
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    const found = edge(range.getClientRects()[0], "left");
    if (found) return found;
  } else if (next) {
    if (node instanceof Text) {
      walker.currentNode = node;
      next = walker.nextNode();
    }
    while (next && !(next instanceof HTMLBRElement) && !(next instanceof Text && next.length)) {
      walker.currentNode = next;
      next = walker.nextNode();
    }
    if (next instanceof Text) return caretSpot(field, next, 0);
    if (next instanceof HTMLBRElement) {
      const found = edge(next.getBoundingClientRect(), "left");
      if (found) return found;
    }
  }
  range.setStart(node, offset);
  const found = edge(range.getClientRects()[0], "left");
  if (found) return found;
  // Nothing typed yet.
  const { left, top } = field.getBoundingClientRect();
  const css = getComputedStyle(field);
  return {
    x: left + parseFloat(css.paddingLeft),
    bottom: top + parseFloat(css.paddingTop) + (parseFloat(css.lineHeight) + letterHeight(field)) / 2,
  };
}

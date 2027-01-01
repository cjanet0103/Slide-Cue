"use client";

import { useId, useRef } from "react";
import styles from "./MonthPicker.module.css";

const GAP = 6;

/** A field that opens a small window of our own under it, for days and times (never the browser's own, which looks foreign). */
export function FieldPopup({
  label,
  text,
  empty,
  height,
  className,
  onOpen,
  children,
}: {
  label: string;
  text: string;
  /** Nothing chosen yet: `text` only tells what belongs here. */
  empty?: boolean;
  /** Room it needs under its button; with less, it opens above. */
  height: number;
  className?: string;
  onOpen?: () => void;
  /** A button with `data-close` in it closes the window once it has done its work. */
  children: React.ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);

  const close = () => popup.current?.hidePopover();

  // A native popover sits above the dialog, so its scroll area cannot cut it off; we only say where.
  const place = (e: React.ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open" || !button.current || !popup.current) return;
    onOpen?.();
    const box = button.current.getBoundingClientRect();
    // Around it may stand a card that says how far down things may go; with no room above either, the window counts.
    const foot = Number(button.current.closest<HTMLElement>("[data-foot]")?.dataset.foot ?? window.innerHeight);
    const end = box.bottom + GAP + height;
    const below = end <= foot || (end <= window.innerHeight && box.top - GAP - height < GAP);
    popup.current.style.left = `${Math.max(GAP, Math.min(box.left, window.innerWidth - 288 - GAP))}px`;
    popup.current.style.top = below ? `${box.bottom + GAP}px` : "auto";
    popup.current.style.bottom = below ? "auto" : `${Math.max(GAP, Math.min(window.innerHeight - box.top + GAP, window.innerHeight - height - GAP))}px`;
    window.addEventListener("scroll", close, { capture: true, once: true });
  };

  return (
    <div
      onKeyDown={(e) => {
        // Escape closes only this, not the dialog around it.
        if (e.key === "Escape" && popup.current?.matches(":popover-open")) e.stopPropagation();
      }}
    >
      <button
        ref={button}
        type="button"
        className={`${styles.field} ${empty ? styles.empty : ""} ${className ?? ""}`}
        popoverTarget={id}
        aria-label={`${label} ${empty ? "미선택" : text}`}
      >
        {text}
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        className={styles.popup}
        role="group"
        aria-label={`${label} 고르기`}
        onBeforeToggle={place}
        onClick={(e) => (e.target as Element).closest("[data-close]") && close()}
      >
        {children}
      </div>
    </div>
  );
}

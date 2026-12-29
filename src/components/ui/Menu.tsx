"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { CheckIcon, MoreIcon } from "./Icons";
import styles from "./Menu.module.css";

interface Props {
  label: string;
  /** MenuItems. A click on one closes the menu, unless it stops the click. */
  children: ReactNode;
  className?: string;
  buttonClassName?: string;
  /** What the button shows; ⋮ by default. */
  button?: ReactNode;
  /** For a main action: as wide as its button, text in body size. */
  large?: boolean;
}

/** A button (⋮) with a small white menu under it. Escape or a click elsewhere closes it. */
export function Menu({ label, children, className = "", buttonClassName = styles.more, button, large = false }: Props) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    // Keep the focus where it was: with it in here, the script list stops following the slide.
    <div ref={wrap} className={`${styles.wrap} ${className}`} onMouseDown={(e) => e.preventDefault()}>
      <button
        type="button"
        className={buttonClassName}
        onClick={() => setOpen(!open)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {button ?? <MoreIcon width={17} height={17} />}
      </button>
      {open && (
        <div
          className={`${styles.menu} ${large ? styles.large : ""}`}
          role="menu"
          aria-label={label}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** A menu line that opens a page in a new tab, so nothing open here is left. */
export function MenuLink({ icon, children, href }: { icon?: ReactNode; children: ReactNode; href: string }) {
  return (
    <Link role="menuitem" className={styles.menuItem} href={href} target="_blank">
      {icon}
      <span className={styles.itemText}>{children}</span>
    </Link>
  );
}

export function MenuItem({
  icon,
  children,
  checked,
  onClick,
}: {
  icon?: ReactNode;
  children: ReactNode;
  /** For a choice: the picked one carries a check. */
  checked?: boolean;
  onClick: (e: ReactMouseEvent) => void;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      className={`${styles.menuItem} ${checked === undefined ? "" : styles.choice}`}
      onClick={onClick}
    >
      {icon}
      <span className={styles.itemText}>{children}</span>
      {checked && <CheckIcon width={16} height={16} />}
    </button>
  );
}

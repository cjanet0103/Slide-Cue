"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type CSSProperties, type ReactNode } from "react";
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
  /** Inside a list that scrolls: laid over the page, so the list doesn't cut it off. */
  floating?: boolean;
}

/** A button (⋮) with a small white menu under it. Escape or a click elsewhere closes it. */
export function Menu({ label, children, className = "", buttonClassName = styles.more, button, large = false, floating = false }: Props) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>();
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
    // A floating menu would stay behind while its button scrolls away.
    const onScroll = () => setOpen(false);
    if (floating) {
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", onScroll);
    }
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, floating]);

  const press = (button: HTMLElement) => {
    if (floating && !open) {
      const { top, bottom, left } = button.getBoundingClientRect();
      const up = window.innerHeight - bottom < 160;
      setPlace({
        position: "fixed",
        left,
        right: "auto",
        ...(up ? { top: "auto", bottom: window.innerHeight - top + 4 } : { top: bottom + 4 }),
      });
    }
    setOpen(!open);
  };

  return (
    // Keep the focus where it was: with it in here, the script list stops following the slide.
    <div ref={wrap} className={`${styles.wrap} ${className}`} onMouseDown={(e) => e.preventDefault()}>
      <button
        type="button"
        className={buttonClassName}
        onClick={(e) => press(e.currentTarget)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {button ?? <MoreIcon width={17} height={17} />}
      </button>
      {open && (
        <div
          className={`${styles.menu} ${large ? styles.large : ""}`}
          style={floating ? place : undefined}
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

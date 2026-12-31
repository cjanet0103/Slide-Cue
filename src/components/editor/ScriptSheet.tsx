"use client";

import { useEffect, useRef } from "react";
import styles from "./Workspace.module.css";

interface Props {
  /** How far it is pulled up beyond its three lines, in % of the window's height. */
  raise: number;
  onChange: (raise: number) => void;
}

/** Room that always stays for the slide and the space around it, in px. */
const SLIDE_ROOM = 310;
/** Pressing the grip opens it to this much of the window. */
const OPEN = 0.56;
const GLIDE_MS = 260;

/**
 * Full screen: the sheet at the foot of the window. Pulled up by its grip it shows more of the
 * script and the slide gets smaller; a press on the grip opens and closes it.
 */
export function ScriptSheet({ raise, onChange }: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; from: number; max: number; moved: boolean } | null>(null);
  const glide = useRef(0);
  useEffect(() => () => cancelAnimationFrame(glide.current), []);

  /** Height without any pulling, and the most it can be pulled up (both % of the window). */
  const limits = () => {
    const vh = window.innerHeight / 100;
    const closed = (sheet.current?.offsetHeight ?? 0) / vh - raise;
    return { closed, max: Math.max(0, 100 - SLIDE_ROOM / vh - closed) };
  };

  const glideTo = (to: number) => {
    cancelAnimationFrame(glide.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onChange(to);
    const from = raise;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / GLIDE_MS);
      onChange(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };

  const toggle = () => {
    const { closed, max } = limits();
    glideTo(raise > 1 ? 0 : Math.min(max, Math.max(0, OPEN * 100 - closed)));
  };

  return (
    <div ref={sheet} className={styles.sheet}>
      <div
        className={styles.grip}
        role="separator"
        aria-orientation="horizontal"
        aria-label="대본 칸 높이 조절"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(raise)}
        tabIndex={0}
        onPointerDown={(e) => {
          e.preventDefault(); // no focus: the arrow keys go on moving slides
          cancelAnimationFrame(glide.current);
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, from: raise, max: limits().max, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const up = d.y - e.clientY;
          if (Math.abs(up) > 4) d.moved = true;
          if (d.moved) onChange(Math.min(d.max, Math.max(0, d.from + (up / window.innerHeight) * 100)));
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) toggle();
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          const { max } = limits();
          if (e.key === "ArrowUp") onChange(Math.min(max, raise + 4));
          else if (e.key === "ArrowDown") onChange(Math.max(0, raise - 4));
          else if (e.key === "Enter" || e.key === " ") toggle();
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
    </div>
  );
}

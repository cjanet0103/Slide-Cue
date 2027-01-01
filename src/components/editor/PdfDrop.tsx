"use client";

import { LoadingStar } from "@/components/brand/LoadingStar";
import { useEffect, useRef, useState } from "react";
import { CheckIcon, FileIcon, UploadIcon } from "@/components/ui/Icons";
import styles from "./PdfDrop.module.css";

/** The PDF being opened, or the one picked. */
export interface PdfPick {
  /** New for every file picked, so its line comes in again. */
  id: number;
  name: string;
  /** 0–1: how many of the real steps (read, open, draw the cover) are behind us. */
  progress: number;
  pageCount?: number;
  thumbnail?: string;
}

/** A whole bar takes at least this long, or a small PDF would only flash by. The form can be used meanwhile. */
const FILL_MS = 900;

/**
 * Where the PDF is dropped or picked. Motion after "File dropzone" of transitions.dev, which SEEUN chose
 * (2026-12-29): the zone lifts under a file, the bar fills, folds away, and the percentage turns into a check.
 */
export function PdfDrop({ pick, busy, onFile }: { pick: PdfPick | null; busy: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="visually-hidden"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same file can be picked again
          if (file) onFile(file);
        }}
        aria-label="발표 PDF 선택"
      />
      <button
        type="button"
        className={`${styles.zone} ${over ? styles.over : ""}`}
        aria-busy={busy}
        onClick={() => !busy && input.current?.click()}
        onDragEnter={() => setOver(!busy)}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (file && !busy) onFile(file);
        }}
      >
        {pick ? (
          <PickedRow key={pick.id} pick={pick} />
        ) : (
          <span className={styles.prompt}>
            <span className={styles.icon}>
              <UploadIcon width={22} height={22} />
            </span>
            <strong>발표 PDF를 끌어다 놓거나 눌러서 선택</strong>
            <span className={styles.sub}>PowerPoint 파일은 PDF로 저장한 뒤 올려 주세요</span>
          </span>
        )}
      </button>
    </>
  );
}

function PickedRow({ pick }: { pick: PdfPick }) {
  const bar = useRef<HTMLElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const left = pick.progress - shown.current;
      // Slower as it nears the step it is waiting for, so it never stands still or runs ahead.
      const speed = pick.progress === 1 ? 1 : Math.min(1, left * 4);
      shown.current = Math.min(pick.progress, shown.current + (Math.max(0, now - last) / FILL_MS) * speed);
      last = now;
      if (bar.current) bar.current.style.scale = `${shown.current} 1`;
      if (pct.current) pct.current.textContent = `${Math.round(shown.current * 100)}%`;
      if (shown.current >= 1) setFilled(true);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [pick.progress]);

  return (
    <span className={`${styles.row} ${filled ? styles.done : ""}`}>
      <span className={styles.cover}>
        <FileIcon width={22} height={22} />
        {filled && pick.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL
          <img src={pick.thumbnail} alt="" />
        )}
      </span>
      <span className={styles.meta}>
        <strong>{pick.name}</strong>
        <span className={styles.bar}>
          <i ref={bar} />
        </span>
        {filled ? (
          <span className={styles.sub}>{pick.pageCount}장 · 눌러서 다른 파일 선택</span>
        ) : (
          <span className={styles.loading} aria-hidden="true">
            <LoadingStar />
            PDF를 불러오는 중이에요
          </span>
        )}
      </span>
      <span className={styles.status}>
        <span ref={pct} className={styles.pct} aria-hidden="true">
          0%
        </span>
        <span className={styles.check}>
          <CheckIcon width={20} height={20} strokeWidth={2.2} />
        </span>
      </span>
      <span className="visually-hidden" role="status">
        {filled ? "PDF를 불러왔어요" : "PDF를 불러오는 중이에요"}
      </span>
    </span>
  );
}

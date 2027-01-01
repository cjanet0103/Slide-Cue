"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CloseIcon, FileIcon, UploadIcon } from "@/components/ui/Icons";
import drop from "./PdfDrop.module.css";
import styles from "./CriteriaField.module.css";

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];
const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;

interface Props {
  files: File[];
  onFiles: (files: File[]) => void;
  text: string;
  onText: (text: string) => void;
  /** Looks like the place for the PDF, as a step of its own before it (SEEUN, 2027-01-01). */
  asZone?: boolean;
}

/**
 * Judging criteria (PRD 6단계). Most presenters paste a screenshot, so Ctrl+V works anywhere
 * in the dialog; picking a file and typing come after it.
 */
export function CriteriaField({ files, onFiles, text, onText, asZone }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [over, setOver] = useState(false);
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const add = (picked: File[]) => {
    const fit = picked.filter((f) => TYPES.includes(f.type) && f.size <= MAX_BYTES);
    const next = [...files, ...fit].slice(0, MAX_FILES);
    setProblem(
      files.length + fit.length > MAX_FILES
        ? `${MAX_FILES}개까지 넣을 수 있어요`
        : fit.length < picked.length
          ? "10MB보다 작은 이미지나 PDF만 넣을 수 있어요"
          : null,
    );
    if (!fit.length) return;
    // The box grows with it: keep all of it in sight.
    flushSync(() => onFiles(next));
    box.current?.scrollIntoView({ block: "nearest" });
  };

  const paste = useRef<(e: ClipboardEvent) => void>(() => {});
  useEffect(() => {
    paste.current = (e) => {
      const data = e.clipboardData;
      if (!data) return;
      const words = data.getData("text");
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      // Copied from a document, letters may come with a picture of themselves.
      if (typing && words) return;
      if (words.trim()) {
        onText(text ? `${text}\n${words}` : words);
      } else if (data.files.length) {
        add([...data.files]);
      } else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => paste.current(e);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const dropping = {
    onDragEnter: () => setOver(true),
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false),
    onDrop: (e: React.DragEvent) => {
      setOver(false);
      if (e.dataTransfer.files.length) add([...e.dataTransfer.files]);
    },
  };
  const picker = (
    <input
      ref={input}
      type="file"
      accept={TYPES.join(",")}
      multiple
      hidden
      aria-label="심사 기준 파일 선택"
      onChange={(e) => {
        add([...(e.target.files ?? [])]);
        e.target.value = "";
      }}
    />
  );
  const trouble = problem && (
    <p className={styles.problem} role="alert">
      {problem}
    </p>
  );

  if (asZone && !writing && !files.length && !text)
    return (
      <div className={styles.field}>
        <button type="button" className={`${drop.zone} ${over ? drop.over : ""}`} onClick={() => input.current?.click()} {...dropping}>
          <span className={drop.prompt}>
            <span className={drop.icon}>
              <UploadIcon width={22} height={22} />
            </span>
            <strong>심사 기준표를 끌어다 놓거나 눌러서 선택</strong>
            <span className={drop.sub}>캡처한 사진은 바로 붙여 넣어도 돼요</span>
          </span>
        </button>
        {picker}
        {trouble}
        <button type="button" className={styles.write} onClick={() => setWriting(true)}>
          직접 쓰기
        </button>
      </div>
    );

  return (
    <div className={styles.field}>
      {/* One box takes it all: a pasted picture or text, a file, or typing */}
      <div
        ref={box}
        className={`${styles.box} ${asZone ? styles.zoned : ""} ${over ? styles.over : ""}`}
        {...dropping}
        onClick={(e) => e.target === e.currentTarget && area.current?.focus()}
      >
        {files.length > 0 && (
          <ul className={styles.files}>
            {files.map((file, i) => (
              <li key={i} className={styles.file}>
                <Preview file={file} />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`심사 기준 ${i + 1} 빼기`}
                  onClick={() => {
                    setProblem(null);
                    onFiles(files.filter((f) => f !== file));
                  }}
                >
                  <CloseIcon width={12} height={12} strokeWidth={2.4} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!(asZone && files.length > 0 && !text && !writing) && (
          <textarea
            ref={area}
            autoFocus={writing}
            className={styles.text}
            value={text}
            onChange={(e) => onText(e.target.value)}
            placeholder={files.length ? "" : "심사 기준 표를 붙여 넣어 주세요"}
            aria-label="심사 기준"
            rows={files.length ? 1 : 2}
          />
        )}
        <button type="button" className={styles.upload} onClick={() => input.current?.click()}>
          <UploadIcon width={16} height={16} />
          {asZone && files.length ? "더 올리기" : "파일 올리기"}
        </button>
        {picker}
      </div>
      {trouble}
    </div>
  );
}

/** A picture itself, or a PDF's name; also in 피드백 남기기. */
export function Preview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  const isImage = file.type.startsWith("image/");
  useEffect(() => {
    if (!isImage || !image.current) return;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);
  if (isImage)
    // eslint-disable-next-line @next/next/no-img-element -- a file on this device
    return <img ref={image} alt={file.name} />;
  return (
    <span className={styles.pdf}>
      <FileIcon width={20} height={20} />
      <span>{file.name}</span>
    </span>
  );
}

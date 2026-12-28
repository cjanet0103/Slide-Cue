"use client";

import { useEffect, useRef, useState } from "react";
import { CONTEXT_KINDS, type ContextKind, type Project, type ProjectInfo } from "@/lib/db";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { Button } from "@/components/ui/Button";
import { FileIcon, UploadIcon } from "@/components/ui/Icons";
import { MonthPicker } from "./MonthPicker";
import styles from "./ProjectInfoDialog.module.css";

const MINUTES = [5, 7, 10, 12, 15, 20];

export interface PickedPdf {
  file: File;
  pageCount: number;
  thumbnail?: string;
}

interface Props {
  /** Edit this deck's details; missing = register a new deck. */
  project?: Project;
  onClose: () => void;
  /** New deck: pdf is always set. Editing: pdf is undefined. */
  onSubmit: (info: ProjectInfo, pdf?: PickedPdf) => Promise<void>;
}

/** Register a presentation (title, situation, PDF, target time), or edit those details later. */
export function ProjectInfoDialog({ project, onClose, onSubmit }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(project?.name ?? "");
  const [kind, setKind] = useState<ContextKind | null>(project?.context?.kind ?? null);
  const [minutes, setMinutes] = useState(project?.targetSec ? String(project.targetSec / 60) : "");
  const [customTime, setCustomTime] = useState(minutes !== "" && !MINUTES.includes(Number(minutes)));
  const [when, setWhen] = useState(project?.when ?? "");
  const [pdf, setPdf] = useState<PickedPdf | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      const doc = await openPdf(file);
      try {
        if (doc.numPages < 1) throw new Error("empty");
        const thumbnail = await renderThumbnail(doc);
        setPdf({ file, pageCount: doc.numPages, thumbnail });
        // Reading takes a moment: keep a title typed meanwhile.
        setName((typed) => (typed.trim() ? typed : file.name.replace(/\.pdf$/i, "")));
      } finally {
        await doc.destroy();
      }
    } catch {
      setPdf(null);
      setError("PDF를 열 수 없어요. 한 장 이상인 PDF 파일을 다시 선택해 주세요.");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const minutesNum = Number(minutes);
  const minutesValid = !minutes.trim() || (minutesNum > 0 && minutesNum <= 180);
  const canSubmit = name.trim() && minutesValid && (project || pdf) && !saving && !reading;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    const info: ProjectInfo = {
      name: name.trim(),
      context: kind ? { kind, name: kind === project?.context?.kind ? project.context.name : "" } : undefined,
      when: when || undefined,
      targetSec: minutes.trim() ? Math.round(minutesNum * 60) : undefined,
    };
    try {
      await onSubmit(info, pdf ?? undefined);
    } catch {
      setError("저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.");
      setSaving(false);
    }
  };

  return (
    <div
      className={styles.overlay}
      // With the calendar open, a click outside closes only the calendar.
      onMouseDown={(e) => e.target === e.currentTarget && !document.querySelector(":popover-open") && onClose()}
    >
      <form className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="info-title" onSubmit={submit}>
        <header className={styles.header}>
          <h2 id="info-title" className={styles.title}>
            {project ? "발표 정보" : "새 발표"}
            {project && <span className={styles.pageCount}>{project.pageCount}장</span>}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
            ×
          </button>
        </header>

        <div className={styles.body}>
          {!project && (
            <div className={styles.field}>
              <span className={styles.label}>발표 자료</span>
              <input
                ref={fileInput}
                type="file"
                accept="application/pdf,.pdf"
                className="visually-hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
                aria-label="발표 PDF 선택"
              />
              <button type="button" className={styles.drop} onClick={() => fileInput.current?.click()} disabled={reading}>
                {pdf ? (
                  <>
                    {pdf.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element -- local data URL
                      <img src={pdf.thumbnail} alt="" className={styles.dropThumb} />
                    ) : (
                      <FileIcon width={28} height={28} />
                    )}
                    <span className={styles.dropText}>
                      <strong>{pdf.file.name}</strong>
                      <span>{pdf.pageCount}장 · 눌러서 다른 파일 선택</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.dropIcon}>
                      <UploadIcon width={22} height={22} />
                    </span>
                    <span className={styles.dropText}>
                      <strong>{reading ? "PDF 여는 중…" : "PDF 선택"}</strong>
                      <span>PowerPoint 파일은 PDF로 저장한 뒤 올려 주세요</span>
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          <label className={styles.field}>
            <span className={styles.label}>발표 제목</span>
            <input
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 2027 창업 경진대회 본선 발표"
              required
            />
          </label>

          <div className={styles.field}>
            <span className={styles.label}>발표 상황</span>
            <div className={styles.kinds} role="radiogroup" aria-label="발표 상황 종류">
              {CONTEXT_KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.kind}
                  className={`${styles.kind} ${kind === k.kind ? styles.kindActive : ""}`}
                  onClick={() => setKind(kind === k.kind ? null : k.kind)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.field}>
            <span className={styles.label}>발표 시기</span>
            <MonthPicker value={when} onChange={setWhen} />
          </div>

          <div className={styles.field}>
            <span className={styles.label}>발표 시간</span>
            <div className={styles.kinds} role="radiogroup" aria-label="발표 시간">
              {MINUTES.map((m) => {
                const on = !customTime && minutesNum === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`${styles.kind} ${on ? styles.kindActive : ""}`}
                    onClick={() => {
                      setCustomTime(false);
                      setMinutes(on ? "" : String(m));
                    }}
                  >
                    {m}분
                  </button>
                );
              })}
              {customTime ? (
                // The chip itself becomes the field; left empty, it turns back into the chip.
                <label className={`${styles.kind} ${styles.customTime}`}>
                  <input
                    type="number"
                    min={0.5}
                    max={180}
                    step="any"
                    inputMode="decimal"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                    onBlur={() => minutes === "" && setCustomTime(false)}
                    aria-label="발표 시간(분)"
                    autoFocus={minutes === ""}
                  />
                  분
                </label>
              ) : (
                <button
                  type="button"
                  role="radio"
                  aria-checked={false}
                  className={styles.kind}
                  onClick={() => {
                    setCustomTime(true);
                    setMinutes("");
                  }}
                >
                  직접 입력
                </button>
              )}
            </div>
            {!minutesValid && <span className={styles.hint}>0.5분에서 180분 사이로 입력해 주세요</span>}
          </div>
        </div>

        {error && <p className={styles.error}>{error}</p>}

        <footer className={styles.footer}>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={!canSubmit}>
            {saving ? "저장 중…" : project ? "저장" : "등록하기"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AUDIENCES, CONTEXT_KINDS, getCriteriaFiles, type ContextKind, type Project, type ProjectInfo } from "@/lib/db";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { Button } from "@/components/ui/Button";
import { CriteriaField } from "./CriteriaField";
import { MonthPicker } from "./MonthPicker";
import { PdfDrop, type PdfPick } from "./PdfDrop";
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
  /** New deck: the day picked in the calendar. */
  initialWhen?: string;
  onClose: () => void;
  /** New deck: pdf is always set. Editing: pdf is undefined. */
  onSubmit: (info: ProjectInfo, pdf?: PickedPdf) => Promise<void>;
}

/** Register a presentation (title, situation, PDF, target time), or edit those details later. */
export function ProjectInfoDialog({ project, initialWhen, onClose, onSubmit }: Props) {
  const picks = useRef(0);
  const body = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(project?.name ?? "");
  const [kind, setKind] = useState<ContextKind | null>(project?.context?.kind ?? null);
  const [minutes, setMinutes] = useState(project?.targetSec ? String(project.targetSec / 60) : "");
  const [customTime, setCustomTime] = useState(minutes !== "" && !MINUTES.includes(Number(minutes)));
  const [when, setWhen] = useState(project?.when ?? initialWhen ?? "");
  const [audience, setAudience] = useState(project?.audience ?? []);
  const [criteriaText, setCriteriaText] = useState(project?.criteriaText ?? "");
  /** undefined = the stored ones aren't read yet, so saving leaves them alone. */
  const [criteriaFiles, setCriteriaFiles] = useState<File[] | undefined>(project ? undefined : []);
  const [pdf, setPdf] = useState<PickedPdf | null>(null);
  const [pick, setPick] = useState<PdfPick | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const projectId = project?.id;
  useEffect(() => {
    if (!projectId) return;
    let stale = false;
    getCriteriaFiles(projectId)
      .then((files) => !stale && setCriteriaFiles((now) => [...files, ...(now ?? [])]))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [projectId]);

  /** Chosen here: what follows comes in with a little movement. Already there on opening, it just stands. */
  const [chosen, setChosen] = useState(false);
  const more = kind !== null || criteriaText !== "" || !!criteriaFiles?.length;
  useEffect(() => {
    if (!chosen || !more) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: still ? "auto" : "smooth" });
  }, [chosen, more]);

  const chooseKind = (next: ContextKind | null) => {
    setKind(next);
    setChosen(true);
    // Listeners of the kind left behind go; typed ones stay.
    const usual = Object.values(AUDIENCES).flat();
    setAudience(audience.filter((a) => !usual.includes(a) || (next && AUDIENCES[next].includes(a))));
  };

  const pickFile = async (file: File) => {
    const started = { id: ++picks.current, name: file.name };
    setError(null);
    setPdf(null);
    setPick({ ...started, progress: 0.4 }); // the steps to come: open, then draw the cover
    setReading(true);
    try {
      const doc = await openPdf(file);
      try {
        if (doc.numPages < 1) throw new Error("empty");
        setPick({ ...started, progress: 0.8 });
        const thumbnail = await renderThumbnail(doc);
        const pageCount = doc.numPages;
        setPdf({ file, pageCount, thumbnail });
        setPick({ ...started, progress: 1, pageCount, thumbnail });
        // Reading takes a moment: keep a title typed meanwhile.
        setName((typed) => (typed.trim() ? typed : file.name.replace(/\.pdf$/i, "")));
      } finally {
        await doc.destroy();
      }
    } catch {
      setPick(null);
      setError("PDF를 열 수 없어요. 한 장 이상인 PDF 파일을 다시 선택해 주세요.");
    } finally {
      setReading(false);
    }
  };

  const minutesNum = Number(minutes);
  const minutesValid = !minutes.trim() || (minutesNum > 0 && minutesNum <= 180);
  const canSubmit = name.trim() && minutesValid && (project || (pdf && minutes.trim() && kind)) && !saving && !reading;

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
      audience: audience.length ? audience : undefined,
      criteriaText: criteriaText.trim() || undefined,
      criteriaFiles,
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
      // A file let go beside the zone must not open in place of the app.
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      // With the calendar open, a click outside closes only the calendar.
      onMouseDown={(e) => e.target === e.currentTarget && !document.querySelector(":popover-open") && onClose()}
    >
      <form className={`${styles.dialog} ${styles.tall}`} role="dialog" aria-modal="true" aria-labelledby="info-title" onSubmit={submit}>
        <header className={styles.header}>
          <h2 id="info-title" className={styles.title}>
            {project ? "발표 정보" : "새 발표"}
            {project && <span className={styles.pageCount}>{project.pageCount}장</span>}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
            ×
          </button>
        </header>

        <div ref={body} className={styles.body}>
          {!project && (
            <div className={styles.field}>
              <span className={styles.label}>발표 자료</span>
              <PdfDrop pick={pick} busy={reading} onFile={(file) => void pickFile(file)} />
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
            <span className={styles.label}>
              발표 시기 <small>(선택)</small>
            </span>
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
                  onClick={() => chooseKind(kind === k.kind ? null : k.kind)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          {kind && (
            <div key={kind} className={`${styles.field} ${chosen ? styles.appear : ""}`}>
              <span className={styles.label}>
                청중 <small>(선택)</small>
              </span>
              <AudienceChips usual={AUDIENCES[kind]} value={audience} onChange={setAudience} />
            </div>
          )}

          {more && (
            <div className={`${styles.field} ${chosen ? styles.appear : ""}`}>
              <span className={styles.label}>
                심사 기준 <small>(선택)</small>
              </span>
              <CriteriaField
                files={criteriaFiles ?? []}
                onFiles={setCriteriaFiles}
                text={criteriaText}
                onText={setCriteriaText}
              />
            </div>
          )}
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

/** Several may be chosen; 직접 입력 turns into a field, and what is typed becomes a chip. */
function AudienceChips({ usual, value, onChange }: { usual: string[]; value: string[]; onChange: (next: string[]) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => {
    const name = typed?.trim();
    if (name && !value.includes(name)) onChange([...value, name]);
    setTyped(null);
  };
  return (
    <div className={styles.kinds} role="group" aria-label="청중">
      {[...usual, ...value.filter((v) => !usual.includes(v))].map((name) => {
        const on = value.includes(name);
        return (
          <button
            key={name}
            type="button"
            aria-pressed={on}
            className={`${styles.kind} ${on ? styles.kindActive : ""}`}
            onClick={() => onChange(on ? value.filter((v) => v !== name) : [...value, name])}
          >
            {name}
          </button>
        );
      })}
      {typed === null ? (
        <button type="button" className={styles.kind} onClick={() => setTyped("")}>
          직접 입력
        </button>
      ) : (
        <input
          className={`${styles.kind} ${styles.customAudience}`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={keep}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault(); // not the whole form
            keep();
          }}
          placeholder="예: 마케팅 실무자"
          aria-label="청중 직접 입력"
          maxLength={30}
          autoFocus
        />
      )}
    </div>
  );
}

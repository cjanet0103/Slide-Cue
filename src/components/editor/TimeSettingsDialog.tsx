"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import base from "./ProjectInfoDialog.module.css";

interface Props {
  targetSec?: number;
  onClose: () => void;
  onSubmit: (targetSec: number | undefined) => Promise<void>;
}

/** 발표 시간 설정: the whole talk's target, saved on the project for the next rehearsals. */
export function TimeSettingsDialog({ targetSec, onClose, onSubmit }: Props) {
  const [total, setTotal] = useState(targetSec ? String(Math.round((targetSec / 60) * 100) / 100) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const valid = !total.trim() || (Number(total) > 0 && Number(total) <= 180);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit(total.trim() ? Math.round(Number(total) * 60) : undefined);
    } catch {
      setError("저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.");
      setSaving(false);
    }
  };

  return (
    <div className={base.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className={`${base.dialog} ${base.small}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="time-title"
        onSubmit={submit}
      >
        <header className={base.header}>
          <h2 id="time-title" className={base.title}>
            발표 시간 설정
          </h2>
          <button type="button" className={base.close} onClick={onClose} aria-label="닫기">
            ×
          </button>
        </header>

        <div className={base.body}>
          <label className={base.field}>
            <span className={base.label}>목표 시간</span>
            <span className={base.minutes}>
              <input
                className={base.input}
                type="number"
                min={0.5}
                max={180}
                step="any"
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                placeholder="7"
                aria-label="목표 시간(분)"
              />
              분
            </span>
            {!valid && <span className={base.hint}>180분 이하로 입력해 주세요</span>}
          </label>
        </div>

        {error && <p className={base.error}>{error}</p>}

        <footer className={base.footer}>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" type="submit" disabled={!valid || saving}>
            {saving ? "저장 중…" : "저장"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

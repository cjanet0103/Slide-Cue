"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import styles from "./ProjectInfoDialog.module.css";

interface Props {
  /** Renaming: the name now. Missing = a new folder. */
  initialName?: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

/** Asks only for a folder's name. */
export function FolderDialog({ initialName, onClose, onSubmit }: Props) {
  const [name, setName] = useState(initialName ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const canSubmit = name.trim() !== "" && !saving;

  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await onSubmit(name.trim());
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <ConfirmDialog
      title={initialName === undefined ? "새 폴더" : "폴더 이름 바꾸기"}
      confirmLabel={initialName === undefined ? "만들기" : "저장"}
      confirmDisabled={!canSubmit}
      onConfirm={submit}
      onCancel={onClose}
    >
      <input
        className={styles.input}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        // Enter that only finishes a Korean letter must not submit.
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && void submit()}
        placeholder="예: 2026 캡스톤 디자인 프로젝트"
        aria-label="폴더 이름"
        maxLength={60}
        autoFocus
      />
      {failed && <p role="alert">저장하지 못했어요. 다시 시도해 주세요.</p>}
    </ConfirmDialog>
  );
}

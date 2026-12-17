"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { adoptSpokenSentence, db, type Run } from "@/lib/db";
import { compareSpoken, resemblance, spokenOnSlide } from "@/lib/refine";
import { splitScript } from "@/lib/scriptSegments";
import styles from "./SpokenCompare.module.css";

/**
 * F2 for one slide of one run: the script used then, next to what was said
 * (on-device transcript). Each sentence can take the spoken wording — fixed up
 * first if recognition got a word wrong — with 대본에 반영. Only that sentence
 * of the current script changes.
 */
export function SpokenCompare({ run, slide }: { run: Run; slide: number }) {
  const project = useLiveQuery(() => db.projects.get(run.projectId), [run.projectId]);
  const used = useLiveQuery(() => db.scriptVersions.get(run.scriptVersionId), [run.scriptVersionId]);
  const currentId = project?.currentScriptVersionId;
  const current = useLiveQuery(() => (currentId ? db.scriptVersions.get(currentId) : undefined), [currentId]);
  if (!used || !current) return null;

  const spoken = spokenOnSlide(run.transcripts, slide);
  const comparison = compareSpoken(used.slides[slide] ?? "", spoken);
  const currentSentences = splitScript(current.slides[slide] ?? "");

  if (comparison.mode === "slide") {
    return (
      <div className={styles.panel}>
        <Row
          projectId={run.projectId}
          slide={slide}
          original={null}
          spoken={comparison.spoken}
          currentSentences={currentSentences}
          defaultTarget={currentSentences[0] ?? null}
        />
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      {comparison.pairs.map((p, i) => {
        // The sentence may have been edited since this run: then point at the closest current one.
        const target = currentSentences.includes(p.sentence)
          ? p.sentence
          : ([...currentSentences].sort((a, b) => resemblance(b, p.sentence) - resemblance(a, p.sentence))[0] ?? null);
        return (
          <Row
            key={`${i}-${p.sentence}`}
            projectId={run.projectId}
            slide={slide}
            original={p.sentence}
            spoken={p.spoken}
            same={p.same}
            currentSentences={currentSentences}
            defaultTarget={target}
          />
        );
      })}
    </div>
  );
}

interface RowProps {
  projectId: string;
  slide: number;
  /** The sentence as written in the run's script; null when comparing the whole slide. */
  original: string | null;
  spoken: string | null;
  same?: boolean;
  currentSentences: string[];
  defaultTarget: string | null;
}

function Row({ projectId, slide, original, spoken, same, currentSentences, defaultTarget }: RowProps) {
  const [draft, setDraft] = useState(spoken ?? "");
  const [target, setTarget] = useState(defaultTarget);
  const [state, setState] = useState<"idle" | "saving" | "applied" | "failed">("idle");

  // The target must still be a sentence of the current script (it can change while open).
  const liveTarget = target && currentSentences.includes(target) ? target : null;
  const edited = original !== null && liveTarget !== original;
  const choose = original === null || edited;

  const apply = async () => {
    if (!liveTarget || !draft.trim()) return;
    setState("saving");
    try {
      const r = await adoptSpokenSentence(projectId, slide, liveTarget, draft);
      setState(r === "applied" ? "applied" : "failed");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className={styles.row}>
      {original !== null && (
        <>
          <span className={styles.label}>대본</span>
          <p className={styles.original}>{original}</p>
        </>
      )}

      <span className={styles.label}>말한 내용</span>
      {spoken === null ? (
        <p className={styles.muted}>이 문장은 인식되지 않았어요</p>
      ) : same ? (
        <p className={styles.muted}>대본대로 말했어요</p>
      ) : state === "applied" ? (
        <p className={styles.applied}>{draft.trim()} · 대본에 반영했어요</p>
      ) : (
        <div className={styles.edit}>
          {/* Fix a misheard word right here before adopting it */}
          <textarea
            className={styles.input}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (state === "failed") setState("idle");
            }}
            rows={Math.max(1, Math.ceil(draft.length / 34))}
            aria-label="말한 내용 (고쳐서 반영할 수 있어요)"
          />
          {choose && (
            <label className={styles.target}>
              <span className={styles.label}>{original === null ? "바꿀 문장" : "지금 대본"}</span>
              <select
                className={styles.select}
                value={liveTarget ?? ""}
                onChange={(e) => setTarget(e.target.value || null)}
              >
                {!liveTarget && <option value="">문장을 골라 주세요</option>}
                {currentSentences.map((s, i) => (
                  <option key={i} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className={styles.actions}>
            {state === "failed" && <span className={styles.fail}>지금 대본에서 그 문장을 찾지 못했어요</span>}
            <button
              type="button"
              className={styles.apply}
              onClick={apply}
              disabled={!liveTarget || !draft.trim() || state === "saving"}
            >
              {state === "saving" ? "반영 중…" : "대본에 반영"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

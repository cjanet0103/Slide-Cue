"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { adoptSpokenSentence, db, dropSentence, putSentenceBack, type DroppedSentence, type Run } from "@/lib/db";
import { runResults, type Finding, type Part, type SlideResult } from "@/lib/results";
import { splitScript } from "@/lib/scriptSegments";
import { CheckIcon, CloseIcon, PencilIcon, ScriptIcon, SpeechIcon } from "@/components/ui/Icons";
import { PaceChart, SlideName } from "./PaceChart";
import styles from "./RunResults.module.css";

/** 전체 in slide order, then by kind; a sentence that only grew is also one that differs from the script. */
const GROUPS: { label: string; kinds: Finding["kind"][] }[] = [
  { label: "전체", kinds: ["missed", "different", "longer", "tangled"] },
  { label: "빠뜨렸어요", kinds: ["missed"] },
  { label: "대본과 달라요", kinds: ["different", "longer"] },
  { label: "꼬였어요", kinds: ["tangled"] },
];
const tagOf = (kind: Finding["kind"]) => GROUPS.slice(1).find((g) => g.kinds.includes(kind))!.label;

interface Props {
  run: Run;
  titles: string[];
  onFocusSlide: (index: number) => void;
}

/**
 * 연습 결과 (PRD 4단계, T14): the pace of the talk as one curve, then the sentences
 * worth fixing, all in slide order or one kind at a time.
 */
export function RunResults({ run, titles, onFocusSlide }: Props) {
  const used = useLiveQuery(() => db.scriptVersions.get(run.scriptVersionId), [run.scriptVersionId]);
  const project = useLiveQuery(() => db.projects.get(run.projectId), [run.projectId]);
  const currentId = project?.currentScriptVersionId;
  const current = useLiveQuery(() => (currentId ? db.scriptVersions.get(currentId) : undefined), [currentId]);
  const results = useMemo(() => used && runResults(used.slides, run), [used, run]);
  if (!results) return null;

  return (
    <section aria-label="연습 결과">
      <PaceChart slides={results.slides} titles={titles} onFocusSlide={onFocusSlide} />
      {results.tracked && (
        <Sentences
          slides={results.slides}
          titles={titles}
          onFocusSlide={onFocusSlide}
          projectId={run.projectId}
          scripts={used?.slides ?? []}
          current={current?.slides}
        />
      )}
    </section>
  );
}

interface SentencesProps {
  slides: SlideResult[];
  titles: string[];
  onFocusSlide: (index: number) => void;
  projectId: string;
  /** As they were in this run. */
  scripts: string[];
  /** The current script; undefined while it loads. */
  current: string[] | undefined;
}

function Sentences({ slides, titles, onFocusSlide, projectId, scripts, current }: SentencesProps) {
  const [open, setOpen] = useState(0);
  const groups = GROUPS.map((g) => {
    const found = slides.map((s) => ({ slide: s.slide, findings: s.findings.filter((f) => g.kinds.includes(f.kind)) })).filter((s) => s.findings.length > 0);
    return { label: g.label, found, n: found.reduce((n, s) => n + s.findings.length, 0) };
  });
  // A slide nobody could hear may hide some: say so instead of "nothing to fix".
  const silent = slides.filter((s) => s.silent);

  return (
    <>
      {groups[0].n > 0 ? (
        <div className={styles.groups}>
          {groups.map((g, i) => (
            <button key={g.label} type="button" className={styles.group} aria-pressed={i === open} disabled={g.n === 0} onClick={() => setOpen(i)}>
              {g.label} <b>{g.n}</b>
            </button>
          ))}
        </div>
      ) : (
        silent.length === 0 && <p className={styles.message}>고칠 문장이 없어요</p>
      )}
      {groups[open].found.map((s) => (
          <section key={`${open}-${s.slide}`} className={styles.slide}>
            <button type="button" className={styles.title} onClick={() => onFocusSlide(s.slide)}>
              <SlideName titles={titles} slide={s.slide} />
            </button>
            <ul className={styles.list}>
              {s.findings.map((finding, i) => (
                <Row
                  key={i}
                  finding={finding}
                  tagged={open === 0}
                  projectId={projectId}
                  slide={s.slide}
                  script={scripts[s.slide] ?? ""}
                  inScript={!!current && splitScript(current[s.slide] ?? "").includes(finding.sentence)}
                />
              ))}
            </ul>
          </section>
        ))}
      {silent.length > 0 && (
        <p className={styles.message}>말소리가 들리지 않은 슬라이드: {silent.map((s) => s.slide + 1).join(", ")}</p>
      )}
    </>
  );
}

interface RowProps {
  finding: Finding;
  /** Say which kind it is: only where kinds are mixed. */
  tagged: boolean;
  projectId: string;
  slide: number;
  /** Of that slide, as it was in this run. */
  script: string;
  /** Still a sentence of the current script: only then can it be replaced. */
  inScript: boolean;
}

/** One sentence to fix; what was said can go into the script (F2), after fixing a misheard word. */
function Row({ finding, tagged, projectId, slide, script, inScript }: RowProps) {
  const spoken = "spoken" in finding ? finding.spoken : null;
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "applied" | "failed">("idle");

  const apply = async () => {
    if (!draft?.trim()) return;
    setState("saving");
    try {
      const done = (await adoptSpokenSentence(projectId, slide, finding.sentence, draft)) === "applied";
      setState(done ? "applied" : "failed");
    } catch {
      setState("failed");
    }
  };

  // A sentence left out on purpose goes out of the script too.
  const [dropped, setDropped] = useState<DroppedSentence | null>(null);
  const drop = async () => {
    setState("saving");
    const out = await dropSentence(projectId, slide, finding.sentence).catch(() => null);
    setDropped(out);
    setState(out ? "idle" : "failed");
  };
  const putBack = async () => {
    if (!dropped) return;
    setState("saving");
    const done = await putSentenceBack(projectId, slide, dropped, splitScript(script)).catch(() => false);
    if (done) setDropped(null);
    setState(done ? "idle" : "failed");
  };

  const editing = draft !== null && state !== "applied";

  return (
    <li className={styles.row}>
      <div className={styles.what}>
        <Line icon={<ScriptIcon width={18} height={18} />} who="대본" quiet>
          {finding.kind === "missed" ? <del className={styles.missed}>{finding.sentence}</del> : finding.sentence}
        </Line>
        {finding.kind !== "missed" && (
          <Line icon={<SpeechIcon width={18} height={18} />} who="말한 내용" editing={editing}>
            {editing ? (
              <span className={styles.edit}>
                <textarea
                  className={styles.input}
                  value={draft}
                  rows={Math.max(1, Math.ceil(draft.length / 24))}
                  aria-label="대본에 넣을 문장"
                  autoFocus
                  onFocus={(e) => e.target.setSelectionRange(draft.length, draft.length)}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (state === "failed") setState("idle");
                  }}
                />
                <button
                  type="button"
                  className={styles.round}
                  onClick={() => {
                    setDraft(null);
                    setState("idle");
                  }}
                  aria-label="취소"
                  title="취소"
                >
                  <CloseIcon />
                </button>
                <button
                  type="button"
                  className={`${styles.round} ${styles.accept}`}
                  onClick={apply}
                  disabled={!draft.trim() || state === "saving"}
                  aria-label="대본에 반영"
                  title="대본에 반영"
                >
                  <CheckIcon />
                </button>
              </span>
            ) : finding.kind === "different" ? (
              <mark className={styles.mark}>{finding.spoken}</mark>
            ) : (
              <Marked parts={finding.parts} />
            )}
          </Line>
        )}
        {state === "failed" && (
          <p className={styles.fail} role="alert">
            {finding.kind === "missed" && !dropped ? "대본에서 빼지 못했어요." : "대본에 넣지 못했어요."} 대본에서 직접 고쳐 주세요.
          </p>
        )}
        {state === "applied" ? (
          <p className={styles.note}>대본에 반영했어요</p>
        ) : (
          !editing &&
          spoken !== null &&
          inScript && (
            <button type="button" className={styles.open} onClick={() => setDraft(spoken)}>
              <PencilIcon width={16} height={16} />
              대본에 반영
            </button>
          )
        )}
        {finding.kind === "missed" &&
          (dropped ? (
            <p className={styles.note}>
              대본에서 뺐어요{" "}
              <button type="button" className={`${styles.open} ${styles.back}`} onClick={putBack} disabled={state === "saving"}>
                되돌리기
              </button>
            </p>
          ) : (
            inScript && (
              <button type="button" className={styles.open} onClick={drop} disabled={state === "saving"}>
                <CloseIcon width={16} height={16} />
                대본에서 빼기
              </button>
            )
          ))}
      </div>
      {tagged && <span className={styles.tag}>{tagOf(finding.kind)}</span>}
    </li>
  );
}

/** One line of a sentence to fix: the icon tells the script from what was said. */
function Line({ icon, who, quiet, editing, children }: { icon: ReactNode; who: string; quiet?: boolean; editing?: boolean; children: ReactNode }) {
  return (
    <p className={styles.line} data-quiet={quiet || undefined} data-editing={editing || undefined}>
      <span className={styles.who} role="img" aria-label={who} title={who}>
        {icon}
      </span>
      <span>{children}</span>
    </p>
  );
}

function Marked({ parts }: { parts: Part[] }) {
  return parts.map((p, i) => (
    <span key={i}>
      {i > 0 && " "}
      {p.mark ? <mark className={styles.mark}>{p.text}</mark> : p.text}
    </span>
  ));
}

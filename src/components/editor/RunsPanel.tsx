"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { deleteRun, listRuns, saveRunMemo, type Run } from "@/lib/db";
import { overallPace, stayedSlides } from "@/lib/results";
import { formatDuration } from "@/lib/timing";
import { ChevronRightIcon, MoreIcon, NoteIcon, TrashIcon } from "@/components/ui/Icons";
import { LoadingPercent } from "@/components/brand/LoadingPercent";
import { PaceChart } from "./PaceChart";
import { Sentences, useRunResults } from "./RunResults";
import menu from "@/components/ui/Menu.module.css";
import styles from "./RunsPanel.module.css";

interface Props {
  projectId: string;
  titles: string[];
  selectedRunId: string | null;
  onSelect: (runId: string) => void;
  onFocusSlide: (index: number) => void;
}

const dateFmt = new Intl.DateTimeFormat("ko-KR", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * 연습 기록 (SEEUN, 2027-01-02, picked from three drafts because the parts ran into each
 * other): every part on a white card, the run shown on top and the others listed below;
 * pressing one of them shows that run instead.
 */
export function RunsPanel({ projectId, titles, selectedRunId, onSelect, onFocusSlide }: Props) {
  const runs = useLiveQuery(() => listRuns(projectId), [projectId]);

  if (!runs) return null;
  if (runs.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>아직 연습 기록이 없어요</p>
        <p className={styles.emptyText}>오른쪽 아래 마이크 버튼으로 첫 연습을 시작해 보세요.</p>
      </div>
    );
  }

  // Numbered per kind, oldest first: 1회차, 2회차, … (live talks counted separately).
  const numberOf = new Map<string, number>();
  const counts: Record<string, number> = {};
  [...runs].reverse().forEach((r) => {
    counts[r.mode] = (counts[r.mode] ?? 0) + 1;
    numberOf.set(r.id, counts[r.mode]);
  });
  const runLabel = (r: Run) => `${numberOf.get(r.id)}회차${r.mode === "live" ? " 실전" : ""}`;
  const selected = runs.find((r) => r.id === selectedRunId) ?? runs[0];
  const others = runs.filter((r) => r.id !== selected.id);

  const neighbourOf = (r: Run) => {
    const i = runs.findIndex((x) => x.id === r.id);
    return runs[i + 1] ?? runs[i - 1];
  };

  return (
    // A new key starts the panel at its top again when another run is chosen.
    <div key={selected.id} className={styles.panel}>
      <RunCards
        run={selected}
        titles={titles}
        onFocusSlide={onFocusSlide}
        head={
          <>
            <h2 className={styles.runNo}>{runLabel(selected)}</h2>
            <span className={styles.date}>{dateFmt.format(selected.startedAt)}</span>
            <RunActions
              run={selected}
              label={runLabel(selected)}
              onDeleted={() => {
                const next = neighbourOf(selected);
                if (next) onSelect(next.id);
              }}
            />
          </>
        }
      />
      {others.length > 0 && (
        <Card title={selected.id === runs[0].id ? "이전 연습 기록" : "다른 연습 기록"}>
          <ul className={styles.otherList}>
            {others.map((r) => (
              <li key={r.id}>
                <div className={styles.otherRow}>
                  <button type="button" className={styles.otherOpen} onClick={() => onSelect(r.id)}>
                    <b>{runLabel(r)}</b>
                    <span className={styles.date}>{dateFmt.format(r.startedAt)}</span>
                    <span>{formatDuration(r.totalMs)}</span>
                    <ChevronRightIcon width={16} height={16} />
                  </button>
                  <RunActions run={r} label={runLabel(r)} onDeleted={() => {}} />
                </div>
                <MemoLine memo={r.memo} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={styles.part}>
      {title && <h3 className={styles.partTitle}>{title}</h3>}
      {children}
    </section>
  );
}

/** One run: the answers at a glance, then the pace, then the sentences to fix. */
function RunCards({ run, titles, onFocusSlide, head }: { run: Run; titles: string[]; onFocusSlide: (index: number) => void; head: ReactNode }) {
  const results = useRunResults(run);
  const stayed = results ? stayedSlides(results.slides) : [];
  const writing = results?.writing ?? null;
  // Nothing heard on a single slide: its pace would be the whole script over the time, far too
  // fast for someone who stopped halfway, so it is left out.
  const unknown = results !== null && writing === null && !results.tracked && stayed.length < 2;
  const pace = results && !unknown ? overallPace(results.slides) : null;
  const fixes = results?.slides.reduce((n, s) => n + s.findings.length, 0);

  return (
    <>
      <Card>
        <div className={styles.head}>{head}</div>
        <MemoLine memo={run.memo} full />
        <dl className={styles.facts}>
          <div>
            <dt>{run.targetSec ? "총 시간 / 목표" : "총 시간"}</dt>
            <dd>
              {formatDuration(run.totalMs)}
              {run.targetSec ? <small> / {formatDuration(run.targetSec * 1000)}</small> : null}
            </dd>
          </div>
          {pace !== null && (
            <div>
              <dt>말 빠르기</dt>
              <dd>{paceWord(pace)}</dd>
            </div>
          )}
          {results?.tracked && writing === null && (
            <div>
              <dt>고칠 문장</dt>
              <dd>{fixes}개</dd>
            </div>
          )}
        </dl>
      </Card>
      {results && stayed.length > 1 && (
        <Card>
          <PaceChart slides={results.slides} titles={titles} onFocusSlide={onFocusSlide} />
        </Card>
      )}
      {/* One slide alone has no curve: a flat line over a single bar said nothing. */}
      {stayed.length === 1 && pace !== null && (
        <Card title="말 빠르기">
          <PaceGauge pace={pace} />
        </Card>
      )}
      {unknown && (
        <Card>
          <p className={styles.unknown}>말소리가 기록되지 않아서 말 빠르기와 고칠 문장을 알 수 없어요.</p>
        </Card>
      )}
      {writing !== null && (
        <Card title="고칠 문장">
          <div className={styles.writing}>
            <LoadingPercent share={writing} label="말한 내용을 확인하고 있어요" />
          </div>
        </Card>
      )}
      {results?.tracked && writing === null && (
        <Card title="고칠 문장">
          <Sentences
            slides={results.slides}
            titles={titles}
            onFocusSlide={onFocusSlide}
            projectId={run.projectId}
            scripts={results.scripts}
            current={results.current}
          />
        </Card>
      )}
    </>
  );
}

/** ±1 are the edges of 듣기 편한 빠르기, beyond ±3 is 많이 (as in the curve). */
function paceWord(pace: number): string {
  if (Math.abs(pace) <= 1) return "듣기 편해요";
  return `${Math.abs(pace) > 3 ? "많이" : "조금"} ${pace > 0 ? "빨라요" : "느려요"}`;
}

/** Where a pace lies between slow and fast; the coloured middle is easy to listen to. */
function PaceGauge({ pace }: { pace: number }) {
  const at = 50 + (Math.max(-3, Math.min(3, pace)) / 3) * 44;
  return (
    <div className={styles.gaugeBox}>
      <span className={styles.gauge} role="img" aria-label={paceWord(pace)}>
        <b style={{ left: `${at}%` }} />
      </span>
      <p className={styles.gaugeEnds} aria-hidden="true">
        <span>느림</span>
        <span>듣기 편한 빠르기</span>
        <span>빠름</span>
      </p>
    </div>
  );
}

/** The run's memo, right under its own row: small grey text after a note icon (2 lines in a closed row, all of it otherwise). */
function MemoLine({ memo, full }: { memo?: string; full?: boolean }) {
  if (!memo?.trim()) return null;
  return (
    <p className={styles.memoLine}>
      <NoteIcon width={14} height={14} className={styles.memoIcon} />
      <span className={full ? styles.memoFull : styles.memoText}>{memo}</span>
    </p>
  );
}

/**
 * ⋮ button for one run: a small menu with 메모 쓰기/고치기 and 삭제.
 * The memo is written in a small card and shown under its own run's row
 * (`MemoLine`), never as a hover popup; 삭제 asks once in a small card.
 */
function RunActions({ run, label, onDeleted }: { run: Run; label: string; onDeleted: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [memoDraft, setMemoDraft] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const anyOpen = menuOpen || memoDraft !== null || confirmDelete;

  // Clicking elsewhere closes the card (an unsaved memo is dropped).
  useEffect(() => {
    if (!anyOpen) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as Element).closest?.(`[data-run-actions="${run.id}"]`)) return;
      setMenuOpen(false);
      setMemoDraft(null);
      setConfirmDelete(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [anyOpen, run.id]);

  const saveMemo = async (text: string) => {
    await saveRunMemo(run.id, text);
    setMemoDraft(null);
  };

  return (
    <div className={styles.actions} data-run-actions={run.id}>
      <div className={styles.iconWrap}>
        <button
          type="button"
          className={`${styles.iconBtn} ${anyOpen ? styles.iconBtnOpen : ""}`}
          onClick={() => {
            const next = !anyOpen;
            setMemoDraft(null);
            setConfirmDelete(false);
            setMenuOpen(next);
          }}
          aria-label={`${label} 메모·삭제`}
          aria-haspopup="menu"
          aria-expanded={anyOpen}
        >
          <MoreIcon width={17} height={17} />
        </button>
        {menuOpen && (
          <div className={menu.menu} role="menu" aria-label={`${label} 메모·삭제`}>
            <button
              type="button"
              role="menuitem"
              className={menu.menuItem}
              onClick={() => {
                setMenuOpen(false);
                setMemoDraft(run.memo ?? "");
              }}
            >
              <NoteIcon width={16} height={16} />
              {run.memo ? "메모 고치기" : "메모 쓰기"}
            </button>
            <button
              type="button"
              role="menuitem"
              className={menu.menuItem}
              onClick={() => {
                setMenuOpen(false);
                setConfirmDelete(true);
              }}
            >
              <TrashIcon width={16} height={16} />
              삭제
            </button>
          </div>
        )}
        {memoDraft !== null && (
          <div className={styles.card} role="dialog" aria-label={`${label} 메모`}>
            <textarea
              className={styles.memoInput}
              value={memoDraft}
              onChange={(e) => setMemoDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setMemoDraft(null);
                else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void saveMemo(memoDraft);
              }}
              placeholder="메모"
              aria-label={`${label} 메모`}
              rows={3}
              autoFocus
            />
            <div className={styles.cardActions}>
              {run.memo && (
                <button type="button" className={`${styles.cardAction} ${styles.cardLeft}`} onClick={() => saveMemo("")}>
                  지우기
                </button>
              )}
              <button type="button" className={styles.cardAction} onClick={() => setMemoDraft(null)}>
                취소
              </button>
              <button type="button" className={`${styles.cardAction} ${styles.cardStrong}`} onClick={() => saveMemo(memoDraft)}>
                저장
              </button>
            </div>
          </div>
        )}
        {confirmDelete && (
          <div className={styles.card} role="dialog" aria-label={`${label} 기록 삭제`}>
            <p className={styles.cardText}>{label} 기록을 삭제하시겠어요? 되돌릴 수 없어요.</p>
            <div className={styles.cardActions}>
              <button type="button" className={styles.cardAction} onClick={() => setConfirmDelete(false)}>
                취소
              </button>
              <button
                type="button"
                className={`${styles.cardAction} ${styles.cardDanger}`}
                onClick={async () => {
                  await deleteRun(run.id);
                  setConfirmDelete(false);
                  onDeleted();
                }}
              >
                삭제
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

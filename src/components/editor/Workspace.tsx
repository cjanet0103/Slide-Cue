"use client";

import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  contextLabel,
  db,
  newId,
  saveSlideTitle,
  updateProjectInfo,
  updateProjectTiming,
  type ScriptVersion,
} from "@/lib/db";
import { formatClock, formatDuration } from "@/lib/timing";
import { useRehearsal } from "@/hooks/useRehearsal";
import { useAudienceLink } from "@/hooks/useAudienceLink";
import { useScriptTracking } from "@/hooks/useScriptTracking";
import { detectLang } from "@/lib/matching";
import { FEEDBACK_READY } from "@/lib/feedback";
import { useHowToSeen, writeHowToSeen, useHowToDraftSeen, writeHowToDraftSeen, useSheet, writeSheet, useFullTheme } from "@/lib/prefs";
import { usePdfDocument } from "@/hooks/usePdfDocument";
import { useSlideTitles } from "@/hooks/useSlideTitles";
import { LoadingStar } from "@/components/brand/LoadingStar";
import { Button } from "@/components/ui/Button";
import {
  ChevronLeftIcon,
  ChevronDownIcon,
  ClockIcon,
  EyeIcon,
  EyeOffIcon,
  FileIcon,
  InfoIcon,
  FullscreenIcon,
  MoonIcon,
  SunIcon,
  FullscreenExitIcon,
  PanelRightIcon,
  PencilIcon,
  ProjectorIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
} from "@/components/ui/Icons";
import { SlideViewer } from "./SlideViewer";
import { PaceBadge } from "./PaceBadge";
import { ScriptSheet } from "./ScriptSheet";
import { ScriptCard } from "./ScriptCard";
import { WholeScriptPanel } from "./WholeScriptPanel";
import { PaneDivider } from "./PaneDivider";
import { StartRehearsalButton, type StartOptions } from "./StartRehearsalButton";
import { RunsPanel } from "./RunsPanel";
import { DECK_STEPS, DRAFT_STEPS, FOUND_STEPS, HowTo, type HowToStep } from "./HowTo";
import { ProjectInfoDialog } from "./ProjectInfoDialog";
import { TimeSettingsDialog } from "./TimeSettingsDialog";
import styles from "./Workspace.module.css";

type ScriptMode = "slides" | "runs";
type Script = Pick<ScriptVersion, "slides" | "marks">;

// Slides/script split, remembered per browser as a convenience.
const SPLIT_KEY = "slidecue.splitRatio";
const DEFAULT_SPLIT = 0.55;
// Whether the script pane is collapsed (slides only), remembered per browser.
const SCRIPTS_CLOSED_KEY = "slidecue.scriptsClosed";
function readScriptsClosed(): boolean {
  try {
    return localStorage.getItem(SCRIPTS_CLOSED_KEY) === "1";
  } catch {
    return false;
  }
}

// Whether rehearsal clocks are hidden, remembered per browser.
const HIDE_CLOCKS_KEY = "slidecue.hideClocks";
function readHideClocks(): boolean {
  try {
    return localStorage.getItem(HIDE_CLOCKS_KEY) === "1";
  } catch {
    return false;
  }
}

function readSplit(): number {
  try {
    const v = Number(localStorage.getItem(SPLIT_KEY));
    return v >= 0.3 && v <= 0.75 ? v : DEFAULT_SPLIT;
  } catch {
    return DEFAULT_SPLIT;
  }
}

/** A clock value that can be masked in place: the real digits keep their width
 * (invisible), and a static placeholder sits on top, so nothing shifts or ticks. */
function MaskedClock({ className, value, masked }: { className: string; value: string; masked: boolean }) {
  return (
    <span className={`${className} ${styles.clockValue}`} data-masked={masked || undefined}>
      <span className={styles.clockReal} aria-hidden={masked || undefined}>
        {/* Albert Sans has no equal-width digits, so each one gets a cell: the clock doesn't shift on a 1 */}
        {[...value].map((ch, i) => (
          <span key={i} className={ch === ":" ? undefined : styles.clockDigit}>
            {ch}
          </span>
        ))}
      </span>
      {masked && (
        <span className={styles.clockMask} aria-label="숨김">
          ––:––
        </span>
      )}
    </span>
  );
}

interface Props {
  projectId: string;
  /** Opens the run history with this run selected (e.g. right after a rehearsal). */
  initialRunId: string | null;
  onBack: () => void;
}

export function Workspace({ projectId, initialRunId, onBack }: Props) {
  const project = useLiveQuery(() => db.projects.get(projectId), [projectId]);
  const versionId = project?.currentScriptVersionId;
  const version = useLiveQuery(() => (versionId ? db.scriptVersions.get(versionId) : undefined), [versionId]);
  const { doc, error } = usePdfDocument(projectId);
  // Runs so far (with no script yet, the run history tab still shows if there are any).
  const runCount = useLiveQuery(() => db.runs.where("projectId").equals(projectId).count(), [projectId]) ?? 0;

  const [current, setCurrent] = useState(0);
  const [mode, setMode] = useState<ScriptMode>(initialRunId ? "runs" : "slides");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialRunId);
  const [editingInfo, setEditingInfo] = useState(false);
  const [editingTime, setEditingTime] = useState(false);
  /** 사용 방법: null = not asked for or closed here, so it opens by itself if never seen. */
  const [howTo, setHowTo] = useState<boolean | null>(null);
  const howToSeen = useHowToSeen();
  const howToDraftSeen = useHowToDraftSeen();
  /** The step it is at; null = its first. */
  const [howToAt, setHowToAt] = useState<HowToStep | null>(null);
  const scriptCol = useRef<HTMLElement>(null);
  // Text in the paste box; null = untouched here, so the one kept on this device counts.
  const [typedScript, setTypedScript] = useState<string | null>(null);
  /** Where the draft's editing bar goes while there are no tabs. */
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const pasted = typedScript ?? project?.pastedScript ?? "";
  // Bumped after applying the whole script so script cards reload their text.
  const [cardsKey, setCardsKey] = useState(0);
  // Applied script, shown until storage has caught up (`version` is a new object after every
  // save); kept any longer, it would bring old text back when the cards are drawn again.
  const [applied, setApplied] = useState<{ over: typeof version; script: Script } | null>(null);
  const applyScript = (script: Script) => {
    setApplied({ over: version, script });
    setCardsKey((k) => k + 1);
  };
  const script: Script | undefined = applied && applied.over === version ? applied.script : version;
  const scriptScroll = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLLIElement | null)[]>([]);
  const pageCount = project?.pageCount ?? 0;
  const splitRef = useRef<HTMLDivElement>(null);
  const [splitRatio, setSplitRatioState] = useState(readSplit);
  const setSplitRatio = (r: number) => {
    setSplitRatioState(r);
    try {
      localStorage.setItem(SPLIT_KEY, String(r));
    } catch {
      // Storage blocked: the width just isn't remembered.
    }
  };

  // Section headings: the presenter's own, else each slide's first line of text.
  const { titles, ready: titlesReady } = useSlideTitles(doc, project?.slideTitles);

  // Rehearsal runs right here in the editor: same slide view, timers in the top bar.
  const rehearsal = useRehearsal({
    projectId,
    pageCount,
    scriptVersionId: versionId ?? "",
    targetSec: project?.targetSec,
    onSaved: (run) => {
      setSelectedRunId(run.id);
      setMode("runs");
    },
  });
  const rehearsing = rehearsal.inProgress;

  const [scriptsClosed, setScriptsClosed] = useState(readScriptsClosed);
  const toggleScripts = () => {
    const next = !scriptsClosed;
    setScriptsClosed(next);
    try {
      localStorage.setItem(SCRIPTS_CLOSED_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until the page reloads.
    }
  };

  const [clocksHidden, setClocksHidden] = useState(readHideClocks);
  const toggleClocks = () => {
    const next = !clocksHidden;
    setClocksHidden(next);
    try {
      localStorage.setItem(HIDE_CLOCKS_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until the page reloads.
    }
  };

  // Live script tracking during rehearsal (speech → highlighted phrase).
  // Auto-advance calls back into changeSlide (declared below), via a ref.
  const advanceRef = useRef<(next: number) => void>(() => {});
  // Edited mid-rehearsal: the script to follow, changed only when an edit is finished, so a half-typed
  // autosave never loses the place. null = the saved script.
  const [followed, setFollowed] = useState<string[] | null>(null);
  const tracking = useScriptTracking(followed ?? version?.slides ?? [], (next) => advanceRef.current(next));

  /** Slide whose script is open for editing. */
  const [editing, setEditing] = useState<number | null>(null);
  const startEditing = (slide: number) => {
    setEditing(slide);
    if (!rehearsing || !version) return;
    void rehearsal.keepScript();
    setFollowed((f) => f ?? version.slides);
  };
  const endEditing = (slide: number, text: string) => {
    setEditing((e) => (e === slide ? null : e));
    setFollowed((f) => f && f.map((t, i) => (i === slide ? text : t)));
  };

  // Slides whose script is covered (외웠는지 확인); all are shown again when the presentation is reopened.
  const [covered, setCovered] = useState<ReadonlySet<number>>(new Set());
  const toggleCovered = (slide: number) => {
    const next = new Set(covered);
    if (!next.delete(slide)) next.add(slide);
    setCovered(next);
  };

  // Full screen: this same screen laid out anew (CSS only), so the place in the script and the clock go on.
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const fullView = full && rehearsing;
  const raise = useSheet();
  /** Full screen starts dark every time, whatever the theme; its sun and moon change only full screen (SEEUN). */
  const [fullDark, setFullDark] = useState(true);
  useFullTheme(fullView, fullDark);
  /** With slides on the projector it only fills this window: the browser leaves full screen when another window opens. */
  const screenRefused = useRef(false);
  const requestScreen = () =>
    void workspaceRef.current?.requestFullscreen?.().catch(() => {
      screenRefused.current = true;
    });
  const showFull = (on: boolean, projector: boolean) => {
    setFull(on);
    setFullDark(true);
    screenRefused.current = false;
    if (on && !projector) requestScreen();
    if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    // Esc, or the iPad's own ✕
    const onChange = () => !document.fullscreenElement && setFull(false);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Browsers allow full screen only right after a click or key. If answering the microphone question took
  // too long, it fills the window and the next click or key does the rest.
  useEffect(() => {
    if (!fullView) return;
    const retry = (e: Event) => {
      if (!screenRefused.current || (e instanceof KeyboardEvent && e.key === "Escape")) return;
      screenRefused.current = false;
      void workspaceRef.current?.requestFullscreen?.().catch(() => {});
    };
    window.addEventListener("click", retry);
    window.addEventListener("keydown", retry);
    return () => {
      window.removeEventListener("click", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [fullView]);

  const changeSlide = (index: number) => {
    setCurrent(index);
    rehearsal.goTo(index);
    tracking.changeSlide(index);
  };

  useEffect(() => {
    advanceRef.current = changeSlide;
  });

  // Audience window (screen 3): it follows `current` — every manual or automatic
  // slide change — and a clicker pressed in that window steps the slide here.
  const audience = useAudienceLink(projectId, current, (delta) => {
    const next = current + delta;
    if (next >= 0 && next < pageCount) changeSlide(next);
  });

  // This session shows the slides on the projector: it isn't saved as a run (the user's choice).
  const [presenting, setPresenting] = useState(false);

  // 종료 asks first, with the clock stopped. `resume`: it was running, so going on starts it again.
  const [ending, setEnding] = useState<{ resume: boolean } | null>(null);
  const askToFinish = () => {
    // Already ended but not saved: nothing left to ask, save it again.
    if (rehearsal.saveError) return rehearsal.retry();
    setEnding({ resume: !rehearsal.paused });
    if (!rehearsal.paused) rehearsal.togglePause();
  };
  const keepRehearsing = () => {
    if (ending?.resume) rehearsal.togglePause();
    setEnding(null);
  };
  // 재개 (button or P) also answers an open 종료 question.
  const togglePause = () => {
    setEnding(null);
    rehearsal.togglePause();
  };
  const endingRef = useRef<HTMLDivElement>(null);
  const keepRef = useRef(keepRehearsing);
  useEffect(() => {
    keepRef.current = keepRehearsing;
  });
  // Clicking elsewhere or Escape closes the question and goes on.
  useEffect(() => {
    if (!ending) return;
    const onDown = (e: MouseEvent) => {
      if (!endingRef.current?.contains(e.target as Node)) keepRef.current();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && keepRef.current();
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [ending]);

  const finishRehearsal = () => {
    setEnding(null);
    showFull(false, presenting);
    const { transcripts, texts, exact } = tracking.stop();
    if (presenting) {
      exact?.cancel();
      rehearsal.discard();
      audience.close();
      setPresenting(false);
    } else {
      const id = newId();
      const saved = rehearsal.finish({ id, transcripts });
      exact?.finish(id, saved, texts);
    }
  };

  /** The browser is asking for the microphone: full screen and the clock wait for the answer (SEEUN). */
  const [askingMic, setAskingMic] = useState(false);
  const cancelStart = () => {
    setAskingMic(false);
    tracking.stop().exact?.cancel();
    if (presenting) audience.close();
    setPresenting(false);
  };

  const startRehearsal = (fromSlide: number, options: StartOptions) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setCurrent(fromSlide);
    setMode("slides");
    setPresenting(options.audience);
    setFollowed(null);
    // Open it first, while the click still counts for opening windows.
    if (options.audience) void audience.open();
    const begin = (slide: number) => {
      setAskingMic(false);
      showFull(options.fullscreen, options.audience);
      rehearsal.start(slide);
    };
    if (!options.tracking) return begin(fromSlide);
    setAskingMic(true);
    tracking.start(fromSlide, {
      lang: options.lang,
      autoAdvance: options.autoAdvance,
      exact: options.exact && !options.audience,
      // The slide may have been changed while the question was open.
      onSettled: begin,
    });
  };

  // Paused: stop listening too, so nothing said meanwhile is heard.
  const { setPaused } = tracking;
  const setTrackingPaused = useRef(setPaused);
  useEffect(() => {
    setTrackingPaused.current = setPaused;
  });
  useEffect(() => setTrackingPaused.current(rehearsal.paused), [rehearsal.paused]);

  // While rehearsing, arrow keys / presentation clicker move slides and P pauses.
  const keys = useRef({ changeSlide, current, pageCount, togglePause, leaveFull: () => {} });
  useEffect(() => {
    // An open 종료 question takes Escape first.
    keys.current = { changeSlide, current, pageCount, togglePause, leaveFull: () => !ending && setFull(false) };
  });
  useEffect(() => {
    if (!rehearsing) return;
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable='true']")) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        if (k.current < k.pageCount - 1) k.changeSlide(k.current + 1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
        e.preventDefault();
        if (k.current > 0) k.changeSlide(k.current - 1);
      } else if (e.key === "p" || e.key === "P") {
        k.togglePause();
      } else if (e.key === "Escape") {
        k.leaveFull();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rehearsing]);

  // Keep the matching script card in view by scrolling only the script list
  // (scrollIntoView would also drag the whole window). Skipped while typing there.
  useEffect(() => {
    const box = scriptScroll.current;
    const card = cardRefs.current[current];
    if (!box || !card || box.contains(document.activeElement)) return;
    const boxTop = box.getBoundingClientRect().top;
    // Following speech: the spoken phrase is kept in the middle instead (TrackedScript).
    if (card.querySelector('[aria-current="true"]')) return;
    const r = card.getBoundingClientRect();
    if (r.top < boxTop || r.bottom > boxTop + box.clientHeight) {
      box.scrollTo({
        top: box.scrollTop + (r.top - boxTop) - 16,
        behavior: "smooth",
      });
    }
  }, [current, mode]);

  if (project === undefined || (versionId && version === undefined)) {
    return <div className={styles.workspace} />;
  }
  if (project === null || !version || !script) {
    return <p className={styles.status}>발표를 찾을 수 없어요. 내 발표 목록에서 다시 선택해 주세요.</p>;
  }

  const hasScript = script.slides.some((t) => t.trim());
  // Until a script is confirmed: the paste box or the divided draft. Not while a card is open:
  // emptying the only script would take the field away from under the cursor.
  const settled = hasScript && !project.scriptDraft;
  const pasteView = mode === "slides" && !settled && !rehearsing && editing === null;
  const viewingRuns = mode === "runs" && !scriptsClosed;
  // Nothing to choose between before there is a script or a run.
  const tabs: { label: string; active: boolean; select: () => void; disabled?: boolean }[] =
    settled || rehearsing || runCount > 0
      ? [
          { label: "대본", active: mode === "slides", select: () => setMode("slides") },
          { label: "연습 기록", active: mode === "runs", select: () => setMode("runs"), disabled: rehearsing },
        ]
      : [];

  // On the divided draft it shows what is only there, the arrows and the AI button: by itself the first
  // time a script was divided, never while someone writes slide by slide.
  const draftHowTo = pasteView && !!project.scriptDraft?.slides.some((s) => s.trim());
  const howToSteps = (!draftHowTo ? DECK_STEPS : project.feedback ? FOUND_STEPS : DRAFT_STEPS).filter((s) => s !== "ai" || FEEDBACK_READY);
  const showHowTo =
    (settled || draftHowTo) &&
    !rehearsing &&
    editing === null &&
    !editingInfo &&
    !editingTime &&
    (howTo ?? (!!doc && titlesReady && mode === "slides" && (draftHowTo ? !howToDraftSeen && !project.feedback && !project.scriptDraft?.byHand : !howToSeen)));
  const howToStep = (step: HowToStep) => {
    setHowTo(true);
    setHowToAt(step);
    if (scriptsClosed) toggleScripts();
    setMode(step === "runs" ? "runs" : "slides");
    if (step === "found") scriptCol.current?.querySelector("[data-script-scroll]")?.scrollTo({ top: 0 });
  };
  const closeHowTo = () => {
    if (draftHowTo) writeHowToDraftSeen();
    else writeHowToSeen();
    setHowTo(false);
    setHowToAt(null);
    setMode("slides");
  };
  const findForHowTo = (step: HowToStep) => {
    if (step === "mic") return endingRef.current?.querySelector('[aria-label="연습 시작"]');
    if (step === "script") return cardRefs.current[current];
    if (step === "edit") return cardRefs.current[current]?.querySelector("[data-script-text]");
    if (step === "move") return scriptScroll.current?.querySelector("[data-arrows]")?.closest("li") ?? scriptCol.current;
    if (step === "found") return scriptCol.current?.querySelector("[data-fitted]");
    if (step === "ai") return barSlot?.querySelector('[aria-label="AI 피드백 받기"]') ?? barSlot ?? scriptCol.current;
    return runCount > 0 ? scriptCol.current : scriptCol.current?.querySelector('[role="tablist"]');
  };

  const overTarget = !!project.targetSec && rehearsal.totalMs > project.targetSec * 1000;

  return (
    <div
      ref={workspaceRef}
      className={`${styles.workspace} ${fullView ? styles.full : ""} ${raise > 3 ? styles.raised : ""}`}
      style={{ "--raise": `${raise}vh` } as React.CSSProperties}
    >
      {fullView && (
        <>
          <ScriptSheet raise={raise} onChange={writeSheet} />
          <div className={styles.corner}>
            {/* Only for full screen; 화면 테마 in 설정 stays as it is */}
            <button
              type="button"
              onClick={() => setFullDark(!fullDark)}
              aria-label={fullDark ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기"}
              title={fullDark ? "밝은 화면으로 바꾸기" : "어두운 화면으로 바꾸기"}
            >
              {fullDark ? <SunIcon width={20} height={20} /> : <MoonIcon width={20} height={20} />}
            </button>
            <button
              type="button"
              onClick={() => showFull(false, presenting)}
              aria-label="전체 화면 끄기"
              title="전체 화면 끄기"
            >
              <FullscreenExitIcon width={20} height={20} />
            </button>
          </div>
        </>
      )}
      <header className={styles.topbar}>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onBack}
          disabled={rehearsing}
          aria-label="내 발표로 돌아가기"
          title={rehearsing ? "발표를 끝낸 뒤 나갈 수 있어요" : "내 발표"}
        >
          <ChevronLeftIcon />
        </button>
        <div className={styles.docTab}>
          <FileIcon width={16} height={16} />
          <span>{project.name}</span>
        </div>
        {rehearsing ? (
          <div className={styles.clocks} aria-label="연습 시간">
            <span
              className={`${styles.recDot} ${rehearsal.paused ? styles.recDotPaused : ""} ${clocksHidden ? styles.recDotStill : ""}`}
              aria-hidden="true"
            />
            <span className={styles.clockLabel}>{rehearsal.paused ? "일시정지" : presenting ? "발표 중" : "연습 중"}</span>
            {/* Hidden = masked in place: same widths, nothing moves or ticks. */}
            <MaskedClock
              className={`${styles.clockMain} ${!clocksHidden && overTarget ? styles.clockOver : ""}`}
              value={formatClock(rehearsal.totalMs)}
              masked={clocksHidden}
            />
            {project.targetSec ? (
              <span className={styles.clockTarget}>/ {formatClock(project.targetSec * 1000)}</span>
            ) : null}
            <span className={styles.clockDivider} aria-hidden="true" />
            <span className={styles.clockLabel}>슬라이드</span>
            <MaskedClock className={styles.clockSlide} value={formatClock(rehearsal.slideMs)} masked={clocksHidden} />
            {/* Toggle hiding the ticking numbers (they keep counting); like a design tool's eye toggle */}
            <button
              type="button"
              className={styles.eyeBtn}
              onClick={toggleClocks}
              aria-pressed={clocksHidden}
              aria-label={clocksHidden ? "시간 보이기" : "시간 숨기기"}
              title={clocksHidden ? "시간 보이기" : "시간 숨기기"}
            >
              {clocksHidden ? <EyeOffIcon width={18} height={18} /> : <EyeIcon width={18} height={18} />}
            </button>
            {/* In full screen it is at the top right (.corner) */}
            {!full && (
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => showFull(true, presenting)}
                aria-label="전체 화면 켜기"
                title="전체 화면 켜기"
              >
                <FullscreenIcon width={18} height={18} />
              </button>
            )}
          </div>
        ) : (
          <div className={styles.infoGroup}>
            <button
              type="button"
              className={styles.infoBtn}
              onClick={() => setEditingInfo(true)}
              title="발표 정보 고치기"
            >
              <span className={styles.infoItem}>
                {project.context ? (
                  <>
                    {contextLabel(project.context.kind)}
                    {project.context.name && <span className={styles.infoName}> · {project.context.name}</span>}
                  </>
                ) : (
                  "발표 정보"
                )}
              </span>
            </button>
            {/* 발표 시간 설정: the target for the whole talk */}
            <button
              type="button"
              className={`${styles.infoBtn} ${styles.timeBtn}`}
              onClick={() => setEditingTime(true)}
              aria-haspopup="dialog"
            >
              <span className={styles.infoItem}>
                <ClockIcon width={15} height={15} />
                {project.targetSec ? `목표 ${formatDuration(project.targetSec * 1000)}` : "발표 시간 설정"}
                <ChevronDownIcon width={14} height={14} />
              </span>
            </button>
          </div>
        )}
        {(settled || draftHowTo) && !rehearsing && (
          <button
            type="button"
            className={`${styles.infoBtn} ${styles.howToBtn}`}
            onClick={() => howToStep(howToSteps[0])}
            aria-haspopup="dialog"
          >
            <span className={styles.infoItem}>
              <InfoIcon width={16} height={16} />
              사용 방법
            </span>
          </button>
        )}
        {fullView && (
          <div className={styles.fullPageNo}>
            <strong>{current + 1}</strong> / {pageCount}
          </div>
        )}
        {/* 연습 시작 / 일시정지 · 종료 live in the round buttons at the bottom right;
            only a failed save is reported up here. */}
        {/* On the projector: shows the link, and brings the slide window back if it was closed */}
        {rehearsing && presenting && !rehearsal.saveError && (
          <div className={styles.topActions}>
            <button
              type="button"
              className={`${styles.infoBtn} ${audience.connected ? styles.audienceOn : ""}`}
              onClick={() => void audience.open()}
              title={audience.connected ? "프로젝터에 슬라이드를 띄우고 있어요" : "프로젝터에 슬라이드 다시 띄우기"}
            >
              <span className={styles.infoItem}>
                <ProjectorIcon width={16} height={16} />
                {audience.connected ? "프로젝터 연결됨" : "프로젝터에 다시 띄우기"}
              </span>
            </button>
          </div>
        )}
        {rehearsal.saveError && (
          <div className={styles.topActions}>
            <span className={styles.saveFail}>기록을 저장하지 못했어요</span>
            <Button variant="primary" onClick={rehearsal.retry} disabled={rehearsal.saving}>
              다시 저장
            </Button>
          </div>
        )}
      </header>

      <div
        ref={splitRef}
        className={`${styles.split} ${scriptsClosed ? styles.splitClosed : ""}`}
        style={
          {
            "--slides-share": `${(splitRatio * 100).toFixed(2)}%`,
          } as React.CSSProperties
        }
      >
        <section className={styles.slidesCol} aria-label="슬라이드">
          {error && <p className={styles.errorBox}>PDF를 열지 못했어요. 대본은 그대로 편집할 수 있어요.</p>}
          <SlideViewer doc={doc} index={current} pageCount={pageCount} onChange={changeSlide} keyboard={!rehearsing} full={fullView} />
          {scriptsClosed && (
            <button
              type="button"
              className={`${styles.paneToggle} ${styles.paneToggleOpen}`}
              onClick={toggleScripts}
              aria-label="대본 열기"
              title="대본 열기"
            >
              <PanelRightIcon />
            </button>
          )}
        </section>

        <PaneDivider
          ratio={splitRatio}
          min={0.3}
          max={0.75}
          onChange={setSplitRatio}
          onReset={() => setSplitRatio(DEFAULT_SPLIT)}
          containerRef={splitRef}
          quiet={rehearsing}
        />

        <section ref={scriptCol} className={styles.scriptCol} aria-label="대본" hidden={scriptsClosed && !fullView}>
          <div className={styles.tabsRow}>
            <button
              type="button"
              className={`${styles.paneToggle} ${styles.paneToggleClose}`}
              onClick={toggleScripts}
              aria-label="대본 닫기"
              title="대본 닫기 (슬라이드만 보기)"
            >
              <PanelRightIcon />
            </button>
            {tabs.length === 0 && <div ref={setBarSlot} className={styles.barSlot} />}
            {tabs.length > 0 && (
              <div className={styles.segmented} role="tablist" aria-label="대본과 연습 기록">
                {tabs.map((tab) => (
                  <button
                    key={tab.label}
                    type="button"
                    role="tab"
                    aria-selected={tab.active}
                    disabled={tab.disabled}
                    className={`${styles.segment} ${tab.active ? styles.segmentActive : ""}`}
                    onClick={tab.select}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {mode === "runs" ? (
            <RunsPanel
              projectId={project.id}
              titles={titles}
              selectedRunId={selectedRunId}
              onSelect={setSelectedRunId}
              onFocusSlide={setCurrent}
            />
          ) : (
            <>
              {pasteView ? (
                <WholeScriptPanel
                  projectId={project.id}
                  project={project}
                  doc={doc}
                  docFailed={error}
                  slides={version.slides}
                  saved={project.scriptDraft}
                  titles={titles}
                  titlesReady={titlesReady || error}
                  onRename={(index, title) => {
                    saveSlideTitle(project.id, index, title).catch(() => {});
                  }}
                  current={current}
                  onFocusSlide={changeSlide}
                  scrollRef={scriptScroll}
                  cardRefs={cardRefs}
                  barSlot={barSlot}
                  showArrows={showHowTo && (howToAt ?? howToSteps[0]) === "move"}
                  pasted={pasted}
                  onPastedChange={setTypedScript}
                  onConfirm={(confirmed) => {
                    // Back to the slides, each page now holding its part.
                    applyScript({ slides: confirmed.slides, marks: confirmed.marks });
                    setTypedScript(null);
                    setHowTo(null); // the steps for the confirmed script, if never seen
                  }}
                />
              ) : (
                <div
                  ref={scriptScroll}
                  className={`${styles.scriptScroll} ${styles.scriptScrollFabRoom} ${
                    tracking.segmentIndex !== null ? styles.scriptScrollCentered : ""
                  }`}
                  data-script-scroll={fullView ? "line" : ""} // "line": the spoken line in the middle, never the whole script
                >
                  <ol className={styles.scriptList}>
                    {Array.from({ length: pageCount }, (_, i) => (
                      <ScriptCard
                        key={`${cardsKey}-${i}`}
                        ref={(el) => {
                          cardRefs.current[i] = el;
                        }}
                        projectId={project.id}
                        index={i}
                        initialText={script.slides[i] ?? ""}
                        initialMarks={script.marks?.[i] ?? []}
                        title={titles[i] ?? ""}
                        titlePending={!titlesReady && !error}
                        active={i === current}
                        onFocusSlide={changeSlide}
                        readOnly={askingMic || (rehearsing && !rehearsal.paused)}
                        editing={editing === i}
                        onEditStart={startEditing}
                        onEditEnd={endEditing}
                        covered={covered.has(i)}
                        onToggleCovered={() => toggleCovered(i)}
                        trackedIndex={rehearsing && i === current ? tracking.segmentIndex : null}
                        waiting={
                          rehearsing && tracking.segmentIndex !== null && i !== current ? (i < current ? "past" : "next") : null
                        }
                        onSelectSegment={tracking.selectSegment}
                        trackChar={tracking.charIndex}
                        onRename={(index, title) => {
                          saveSlideTitle(project.id, index, title).catch(() => {});
                        }}
                      />
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}

        </section>

        {/* One round button in the bottom-right corner: 연습 시작 (mic), or
            일시정지/재개 · 종료 while rehearsing. Hidden while a script is being
            divided and while reading 연습 기록; on the empty paste screen it times a talk without a script. */}
        {!(pasteView && (project.scriptDraft || pasted.trim())) && (rehearsing || !viewingRuns) && (
          <div ref={endingRef} className={styles.fab}>
            {rehearsing ? (
              <>
                {ending && (
                  // Right above the buttons, so the hand is already there. Keys pressed in it don't move slides.
                  <div
                    className={styles.endCard}
                    role="dialog"
                    aria-labelledby="end-title"
                    onKeyDown={(e) => {
                      if (e.key !== "Escape") e.stopPropagation();
                    }}
                  >
                    <p id="end-title" className={styles.endTitle}>
                      {presenting ? "발표를 종료하시겠어요?" : "연습을 종료하시겠어요?"}
                    </p>
                    <p className={styles.endTime}>
                      <span className={`${styles.clockMain} ${overTarget ? styles.clockOver : ""}`}>
                        {formatClock(rehearsal.totalMs)}
                      </span>
                      {project.targetSec ? (
                        <span className={styles.endTarget}>/ {formatClock(project.targetSec * 1000)}</span>
                      ) : null}
                    </p>
                    <div className={styles.endActions}>
                      <Button variant="soft" onClick={keepRehearsing} autoFocus>
                        계속하기
                      </Button>
                      <Button variant="accept" onClick={finishRehearsal}>
                        종료하기
                      </Button>
                    </div>
                  </div>
                )}
                {tracking.status !== "off" && (
                  <PaceBadge
                    key={String(rehearsal.paused)} // going on is a new start: heard, not still silent
                    heard={tracking.heard}
                    pace={tracking.pace}
                    paused={rehearsal.paused}
                    stopped={
                      tracking.status === "manual"
                        ? tracking.manualReason === "denied"
                          ? "마이크가 꺼져\u00a0있어요"
                          : "음성\u00a0인식이 멈췄어요"
                        : null
                    }
                  />
                )}
                {rehearsal.paused && (
                  <button
                    type="button"
                    className={`${styles.fabBtn} ${styles.fabBtnQuiet}`}
                    // Pressed again while editing: stay in the field.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setEnding(null); // stays paused
                      if (scriptsClosed && !fullView) toggleScripts();
                      startEditing(current);
                    }}
                    aria-label="대본 고치기"
                    title="대본 고치기"
                  >
                    <PencilIcon width={22} height={22} />
                  </button>
                )}
                <button
                  type="button"
                  className={`${styles.fabBtn} ${styles.fabBtnQuiet}`}
                  onClick={togglePause}
                  disabled={rehearsal.saving}
                  aria-label={rehearsal.paused ? "재개" : "일시정지"}
                  title={rehearsal.paused ? "재개" : "일시정지"}
                >
                  {rehearsal.paused ? <PlayIcon width={22} height={22} /> : <PauseIcon width={28} height={28} />}
                </button>
                <button
                  type="button"
                  className={styles.fabBtn}
                  onClick={ending ? keepRehearsing : askToFinish}
                  disabled={rehearsal.saving}
                  aria-label={rehearsal.saving ? "저장 중" : "종료"}
                  title={rehearsal.saving ? "저장 중…" : "종료"}
                >
                  <StopIcon width={22} height={22} />
                </button>
              </>
            ) : askingMic ? (
              // Shown only if the answer takes a moment (see .micCard): once allowed, it starts at once.
              <div className={`${styles.endCard} ${styles.micCard}`} role="status">
                <p className={styles.endTitle}>
                  <LoadingStar size={18} />
                  마이크를 허용하면 시작돼요
                </p>
                <Button variant="soft" onClick={cancelStart}>
                  취소
                </Button>
              </div>
            ) : (
              <StartRehearsalButton
                current={current}
                defaultLang={detectLang(version.slides.join(" "))}
                onStart={startRehearsal}
                secondScreen={audience.secondScreen}
                onPrepareAudience={() => void audience.prepare()}
              />
            )}
          </div>
        )}
      </div>

      {showHowTo && <HowTo steps={howToSteps} find={findForHowTo} onStep={howToStep} onClose={closeHowTo} />}

      {editingTime && (
        <TimeSettingsDialog
          targetSec={project.targetSec}
          onClose={() => setEditingTime(false)}
          onSubmit={async (targetSec) => {
            await updateProjectTiming(project.id, targetSec);
            setEditingTime(false);
          }}
        />
      )}

      {editingInfo && (
        <ProjectInfoDialog
          project={project}
          onClose={() => setEditingInfo(false)}
          onSubmit={async (info) => {
            await updateProjectInfo(project.id, info);
            setEditingInfo(false);
          }}
        />
      )}
    </div>
  );
}

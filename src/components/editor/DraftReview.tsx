"use client";

import { FULL_MS, LoadingPercent } from "@/components/brand/LoadingPercent";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { saveAllSlideScripts, saveFeedback, savePastedScript, saveScriptDraft, type Project, type ScriptDraft } from "@/lib/db";
import { FEEDBACK_READY, placeNotes, type Feedback, type FeedbackNote, type FeedbackProblem } from "@/lib/feedback";
import { FeedbackError, requestFeedback } from "@/lib/feedbackClient";
import { replaceInMarks, type Mark } from "@/lib/marks";
import { readAiAgreed, writeAiAgreed } from "@/lib/prefs";
import { replaceSentence } from "@/lib/refine";
import { segmentStarts, splitScript } from "@/lib/scriptSegments";
import { moveBorder } from "@/lib/scriptAlign";
import { Button } from "@/components/ui/Button";
import { ArrowDownIcon, ArrowUpIcon, RedoIcon, UndoIcon, WandIcon } from "@/components/ui/Icons";
import { FeedbackConsent, FeedbackSummary, NotedScript } from "./Feedback";
import { fillField, lineBreakOnEnter, pasteLetters, readField } from "./ScriptField";
import { LoginDialog } from "./LoginDialog";
import { ShortCaret } from "./ShortCaret";
import { StyleToolbar } from "./StyleToolbar";
import workspace from "./Workspace.module.css";
import styles from "./WholeScriptPanel.module.css";

const NO_MARKS: Mark[] = [];
/** Why there is no feedback; login has its own dialog. */
const PROBLEMS: Record<Exclude<FeedbackProblem, "login">, string> = {
  used: "무료 피드백 1회를 이미 썼어요.",
  busy: "다른 창에서 피드백을 받고 있어요. 잠시 뒤 다시 시도해 주세요.",
  files: "심사 기준 파일이 너무 커요. 발표 정보에서 모두 합쳐 4MB보다 작게 바꿔 주세요.",
  long: "대본이 너무 길어 한 번에 분석할 수 없어요.",
  failed: "피드백을 받지 못했어요. 횟수는 줄지 않았으니 다시 시도해 주세요.",
};
/** Typing on one slide without a longer pause is undone in one go. */
const TYPING_PAUSE_MS = 1000;
const UNDO_STEPS = 100;
/** How long the AI is shown at one sentence while its answer is awaited. */
const READ_MS = 1800;
/** How long the feedback usually takes; its answer comes in one piece, so the percentage goes by time. */
const USUAL_MS = 20_000;
/** The sentence being read is scrolled up before it gets this near to the bottom. */
const SCROLL_EDGE = 72;

/** One screen line of a sentence, measured from the top left of its script. */
interface Row {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface DraftReviewProps {
  projectId: string;
  project: Project;
  value: ScriptDraft;
  error: string | null;
  onChange: (next: ScriptDraft) => void;
  onBack: () => void;
  titles: string[];
  titlesReady: boolean;
  onRename: (index: number, title: string) => void;
  current: number;
  onFocusSlide: (index: number) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  cardRefs: RefObject<(HTMLLIElement | null)[]>;
  /** Where the bar goes: the row the tabs will take; null while tabs are there. */
  barSlot: HTMLElement | null;
  onConfirm: (confirmed: ScriptDraft) => void;
  /** 사용 방법 points at the arrows, so they are shown without a pointer. */
  showArrows: boolean;
}

/**
 * The divided draft. It looks like the script itself, but headings and text are typed in
 * right where they stand, as in a document. Undo is in the bar on top, the styles come up
 * over selected words as in the script, and the arrows that move the border beside the
 * sentence under the pointer.
 */
export function DraftReview({
  projectId,
  project,
  value,
  error,
  onChange: save,
  onBack,
  titles,
  titlesReady,
  onRename,
  current,
  onFocusSlide,
  scrollRef,
  cardRefs,
  barSlot,
  onConfirm,
  showArrows,
}: DraftReviewProps) {
  const { slides } = value;
  const fields = useRef<(HTMLDivElement | null)[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The sentence the arrows stand beside. */
  const [spot, setSpot] = useState<{ slide: number; sentence: number; top: number } | null>(null);
  /** What an arrow would take along, or what it just moved. */
  const [example, setExample] = useState<{ slide: number; top: number; height: number } | null>(null);
  const [tint, setTint] = useState<{ slide: number; top: number; height: number } | null>(null);
  const [past, setPast] = useState<ScriptDraft[]>([]);
  const [future, setFuture] = useState<ScriptDraft[]>([]);
  const typing = useRef({ slide: -1, at: 0 });
  /** Consent is asked only the first time. */
  const [asking, setAsking] = useState(false);
  const [reading, setReading] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [problem, setProblem] = useState<FeedbackProblem | null>(null);
  /** The sentence shown as being read. */
  const [readAt, setReadAt] = useState<{ slide: number; sentence: number; top: number; height: number; width: number } | null>(null);
  const feedback = FEEDBACK_READY && project.feedback?.talk ? project.feedback : undefined;
  const applied = value.applied ?? [];
  const notes = placeNotes(slides, feedback?.notes ?? [], applied);

  useLayoutEffect(() => {
    if (!("highlights" in CSS)) return; // The notes stand level with their sentences anyway.
    const ranges = notes.flatMap((list, i) => {
      const field = fields.current[i];
      if (!field) return [];
      return list.map(({ start, end }) => {
        const range = document.createRange();
        range.setStart(...pointAt(field, start, true));
        range.setEnd(...pointAt(field, end));
        return range;
      });
    });
    CSS.highlights.set("feedback-note", new Highlight(...ranges));
    return () => void CSS.highlights.delete("feedback-note");
  });

  const latest = useRef({ slides, current, onFocusSlide });
  useEffect(() => {
    latest.current = { slides, current, onFocusSlide };
  });
  // The script is read sentence by sentence, from the top, over again until the answer is here,
  // with the slide being read beside it.
  useEffect(() => {
    const pane = scrollRef.current;
    if (!reading || !pane || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    pane.scrollTo({ top: 0 });
    let k = 0;
    // The page follows only until the presenter scrolls or clicks somewhere.
    let follow = true;
    let shownSlide = -1;
    const leave = () => (follow = false);
    const next = () => {
      const all = latest.current.slides.flatMap((s, slide) => splitScript(s).map((_, sentence) => ({ slide, sentence })));
      const at = all[k++ % all.length];
      const field = at && fields.current[at.slide];
      const rows = field ? sentenceRows(field, readField(field).text)[at.sentence] : undefined;
      if (!field || !rows?.length) return;
      const [top, bottom] = [rows[0].top, rows[rows.length - 1].bottom];
      setReadAt({ ...at, top: top - 5, height: bottom - top + 10, width: Math.max(...rows.map((r) => r.right)) + 16 });
      if (shownSlide >= 0 && latest.current.current !== shownSlide) leave(); // another slide was chosen
      if (follow && at.slide !== shownSlide) latest.current.onFocusSlide((shownSlide = at.slide));
      const y = field.getBoundingClientRect().top + bottom;
      const box = pane.getBoundingClientRect();
      if (follow && (y > box.bottom - SCROLL_EDGE || y < box.top)) pane.scrollBy({ top: y - box.top - box.height / 3, behavior: "smooth" });
    };
    const timer = setInterval(next, READ_MS);
    pane.addEventListener("wheel", leave, { passive: true });
    pane.addEventListener("pointerdown", leave);
    return () => {
      clearInterval(timer);
      pane.removeEventListener("wheel", leave);
      pane.removeEventListener("pointerdown", leave);
      setReadAt(null);
    };
  }, [reading, scrollRef]);

  /** `typed`, `now`: the slide being typed in and when, so letters are put together into one step. */
  const change = (next: ScriptDraft, typed = -1, now = 0) => {
    const goesOn = typed >= 0 && typing.current.slide === typed && now - typing.current.at < TYPING_PAUSE_MS;
    typing.current = { slide: typed, at: now };
    if (!goesOn) setPast((p) => [...p.slice(1 - UNDO_STEPS), value]);
    setFuture([]);
    save({ ...next, touched: true });
  };

  const step = (from: ScriptDraft[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const next = from[from.length - 1];
    if (!next) return;
    typing.current.slide = -1;
    setSpot(null);
    setTint(null);
    flushSync(() => {
      setFrom(from.slice(0, -1));
      setTo((s) => [...s, value]);
      save(next);
    });
    // The cursor goes where the text changed.
    const slide = slides.findIndex((s, i) => s !== next.slides[i]);
    const field = fields.current[slide];
    if (field?.contains(document.activeElement)) {
      const [a, b] = [slides[slide], next.slides[slide]];
      const shorter = Math.min(a.length, b.length);
      let start = 0;
      while (start < shorter && a[start] === b[start]) start++;
      let same = 0;
      while (same < shorter - start && a.at(-1 - same) === b.at(-1 - same)) same++;
      getSelection()?.collapse(...pointAt(field, b.length - same));
    }
    if (slide >= 0) onFocusSlide(slide);
  };
  const undo = () => step(past, setPast, setFuture);
  const redo = () => step(future, setFuture, setPast);

  const keys = useRef({ undo, redo });
  useEffect(() => {
    keys.current = { undo, redo };
  });
  useEffect(() => {
    // Also with nothing focused: an arrow just pressed can be taken back with Ctrl+Z.
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, dialog")) return;
      const again = e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey);
      if (!again && e.code !== "KeyZ") return;
      e.preventDefault();
      if (again) keys.current.redo();
      else keys.current.undo();
    };
    // The browser's own menu would undo letters behind our back.
    const onUndo = (e: InputEvent) => {
      if (e.inputType !== "historyUndo" && e.inputType !== "historyRedo") return;
      if (!(e.target instanceof HTMLElement) || !e.target.isContentEditable) return;
      e.preventDefault();
      if (e.inputType === "historyUndo") keys.current.undo();
      else keys.current.redo();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeinput", onUndo);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeinput", onUndo);
    };
  }, []);

  /** Puts the arrows beside the sentence at this height; none there, no arrows. */
  const pointTo = (slide: number, x: number, y: number) => {
    const field = fields.current[slide];
    if (!field) return;
    const box = field.getBoundingClientRect();
    const lines = sentenceRows(field, slides[slide]);
    const level = lines
      .map((rows, sentence) => ({ rows, sentence }))
      .filter(({ rows }) => rows.length && y - box.top >= rows[0].top - 5 && y - box.top <= rows[rows.length - 1].bottom + 5);
    const at = level.find(({ rows }) => rows.some((r) => x - box.left >= r.left && x - box.left <= r.right)) ?? level[0];
    setSpot((s) => {
      if (!at) return null;
      const top = at.rows[0].top;
      return s?.slide === slide && s.sentence === at.sentence && s.top === top ? s : { slide, sentence: at.sentence, top };
    });
  };

  const tintSentences = (slide: number, from: number, to: number) => {
    const field = fields.current[slide];
    const rows = field ? sentenceRows(field, readField(field).text).slice(from, to).flat() : [];
    if (rows.length) setTint({ slide, top: rows[0].top - 5, height: rows[rows.length - 1].bottom - rows[0].top + 10 });
  };

  const move = (slide: number, sentence: number, by: -1 | 1, byKeyboard: boolean) => {
    const to = slide + by;
    const already = splitScript(slides[to]).length;
    const moved = by < 0 ? sentence + 1 : splitScript(slides[slide]).length - sentence;
    flushSync(() => {
      setSpot(null);
      change({ ...value, ...moveBorder(slides, value.marks ?? [], slide, sentence, by) });
    });
    onFocusSlide(to);
    tintSentences(to, by < 0 ? already : 0, by < 0 ? already + moved : moved);
    if (byKeyboard) fields.current[to]?.focus(); // the pressed arrow is gone
  };

  // What was moved is shown for a moment.
  const shown = tint && !spot ? tint : null;
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setTint(null), 900);
    return () => clearTimeout(timer);
  }, [shown]);

  // For 사용 방법: the first sentence of the second slide, or of whichever has one.
  useEffect(() => {
    if (!showArrows) return;
    const has = (s: string) => !!s.trim();
    const slide = Math.max(slides.findIndex((s, i) => i > 0 && has(s)), 0);
    const field = fields.current[slide];
    if (!field) return;
    cardRefs.current[slide]?.scrollIntoView({ block: "nearest" });
    const observer = new ResizeObserver(() => {
      const rows = sentenceRows(field, readField(field).text)[0];
      if (rows?.length) setExample({ slide, top: rows[0].top, height: rows[rows.length - 1].bottom - rows[0].top });
    });
    observer.observe(field);
    return () => {
      observer.disconnect();
      setExample(null);
    };
  }, [showArrows, slides, cardRefs]);

  const ask = async () => {
    setAsking(false);
    setReading(true);
    setAnswered(false);
    setProblem(null);
    try {
      const answer = await requestFeedback(project, slides);
      setAnswered(true);
      await new Promise((r) => setTimeout(r, FULL_MS));
      await saveFeedback(projectId, answer);
      flushSync(() => setReading(false)); // stops the reading first, or its last tick turns the slide again
      latest.current.onFocusSlide(0);
      scrollRef.current?.scrollTo({ top: 0 });
    } catch (e) {
      setProblem(e instanceof FeedbackError ? e.problem : "failed");
    } finally {
      setReading(false);
    }
  };

  // The one free feedback would be lost with the page.
  useEffect(() => {
    if (!reading) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [reading]);

  const keep = (next: Feedback) => void saveFeedback(projectId, next).catch(() => {});

  /** The note goes with its sentence, so undoing brings both back. */
  const applyNote = (slide: number, { id, original, add }: FeedbackNote, wording: string) => {
    const text = slides[slide];
    const next = add ? text.replace(original, () => `${original}\n${wording}`) : replaceSentence(text, original, wording);
    if (next === null) return;
    const marks = slides.map((_, k) => value.marks?.[k] ?? NO_MARKS);
    const start = text.indexOf(original);
    const grown = next.length - text.length;
    marks[slide] = add
      ? replaceInMarks(marks[slide], start + original.length, 0, grown)
      : replaceInMarks(marks[slide], start, original.length, original.length + grown);
    change({ ...value, slides: slides.map((s, k) => (k === slide ? next : s)), marks, applied: [...applied, id] });
  };

  const confirm = async () => {
    setConfirming(true);
    setFailed(false);
    try {
      await saveAllSlideScripts(projectId, slides, value.marks);
      await saveFeedback(projectId, undefined); // it belongs to this draft
      await saveScriptDraft(projectId, undefined);
      await savePastedScript(projectId, "");
      onConfirm(value);
    } catch {
      setFailed(true);
      setConfirming(false);
    }
  };

  const bar = (
    <div className={styles.top}>
      <DraftBar onUndo={past.length ? undo : undefined} onRedo={future.length ? redo : undefined} />
      {/* Asked for once: the percentage stands in its place while it is awaited, and nothing once it is here */}
      {FEEDBACK_READY && !feedback && !reading && (
        <Button
          variant="ai"
          aria-label="AI 피드백 받기"
          onClick={() => (readAiAgreed() ? void ask() : setAsking(true))}
          disabled={confirming || slides.every((s) => !s.trim())}
        >
          <WandIcon />
          <span className={styles.long}>AI 피드백 받기</span>
          <span className={styles.short}>AI 피드백</span>
        </Button>
      )}
      {reading && <LoadingPercent label="AI가 대본을 읽고 있어요" usualMs={USUAL_MS} done={answered} />}
    </div>
  );

  return (
    <div className={styles.panel}>
      {barSlot ? createPortal(bar, barSlot) : <div className={styles.barRow}>{bar}</div>}
      <div ref={scrollRef} className={workspace.scriptScroll} data-script-scroll>
        {value.byOrder && <p className={styles.note}>슬라이드에 글자가 없어 순서대로 나눴어요. 나뉜 곳을 확인해 주세요.</p>}
        {feedback && (
          <FeedbackSummary feedback={feedback} />
        )}
        <ol className={workspace.scriptList}>
          {slides.map((text, i) => (
            <li
              key={i}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className={`${workspace.section} ${i === current ? workspace.sectionActive : ""}`}
              onMouseMove={(e) => {
                if (!e.buttons && !(e.target as Element).closest("[data-arrows]")) pointTo(i, e.clientX, e.clientY);
              }}
              onMouseLeave={() => {
                setSpot(null);
                setTint(null);
              }}
            >
              <span className={workspace.sectionNo} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className={workspace.sectionBody}>
                <div className={styles.head}>
                  {titlesReady ? (
                    <input
                      key={titles[i]}
                      className={`${workspace.sectionTitle} ${styles.title}`}
                      spellCheck={false}
                      defaultValue={titles[i]}
                      placeholder={`슬라이드 ${i + 1}`}
                      aria-label={`${i + 1}번 슬라이드 제목`}
                      onFocus={() => onFocusSlide(i)}
                      onBlur={(e) => {
                        const title = e.currentTarget.value.trim();
                        if (!title) e.currentTarget.value = titles[i] ?? "";
                        if (title !== (titles[i] ?? "")) onRename(i, title);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                      }}
                    />
                  ) : (
                    <span className={`${workspace.titlePending} ${styles.pending}`} />
                  )}
                </div>
                <NotedScript
                  notes={notes[i]}
                  text={text}
                  pointAt={(at) => (fields.current[i] ? pointAt(fields.current[i], at) : null)}
                  onKeep={(note) => feedback && keep({ ...feedback, notes: feedback.notes.filter((n) => n !== note) })}
                  onApply={(note, wording) => applyNote(i, note, wording)}
                >
                  {readAt?.slide === i && (
                    <span key={readAt.sentence} className={styles.reading} style={{ top: readAt.top, height: readAt.height, width: readAt.width }} />
                  )}
                  {tint?.slide === i && <span className={styles.tint} style={{ top: tint.top, height: tint.height }} />}
                  {example?.slide === i && (
                    <>
                      <span className={styles.tint} style={{ top: example.top - 5, height: example.height + 10 }} />
                      <span data-arrows className={`${styles.arrows} ${styles.example}`} style={{ top: example.top }} aria-hidden="true">
                        <ArrowUpIcon width={20} height={24} strokeWidth={1.5} />
                        <ArrowDownIcon width={20} height={24} strokeWidth={1.5} />
                      </span>
                    </>
                  )}
                  {spot?.slide === i && !example && (
                    <span data-arrows className={styles.arrows} style={{ top: spot.top }}>
                      {([-1, 1] as const)
                        .filter((by) => slides[i + by] !== undefined)
                        .map((by) => {
                          const to = by < 0 ? "이전 슬라이드로" : "다음 슬라이드로";
                          const show = () =>
                            tintSentences(i, by < 0 ? 0 : spot.sentence, by < 0 ? spot.sentence + 1 : Infinity);
                          return (
                            <button
                              key={by}
                              type="button"
                              aria-label={to}
                              onMouseDown={(e) => e.preventDefault()}
                              onMouseEnter={show}
                              onMouseLeave={() => setTint(null)}
                              onFocus={show}
                              onBlur={() => setTint(null)}
                              onClick={(e) => move(i, spot.sentence, by, e.detail === 0)}
                            >
                              {by < 0 ? <ArrowUpIcon width={20} height={20} strokeWidth={1.5} /> : <ArrowDownIcon width={20} height={20} strokeWidth={1.5} />}
                              <span className={styles.to} aria-hidden="true">
                                {to}
                              </span>
                            </button>
                          );
                        })}
                    </span>
                  )}
                  <DraftField
                    fieldRef={(el) => {
                      fields.current[i] = el;
                    }}
                    label={`${i + 1}번 슬라이드 대본`}
                    text={text}
                    marks={value.marks?.[i] ?? NO_MARKS}
                    onFocus={() => onFocusSlide(i)}
                    // With the arrow keys the arrows follow the cursor, then Shift+Tab reaches them.
                    onCursor={(rect) => pointTo(i, rect.left, rect.top + rect.height / 2)}
                    onChange={(typed, marks, letters, at) => {
                      setSpot(null);
                      setTint(null);
                      change(
                        {
                          ...value,
                          slides: slides.map((s, k) => (k === i ? typed : s)),
                          marks: slides.map((_, k) => (k === i ? marks : (value.marks?.[k] ?? NO_MARKS))),
                        },
                        letters ? i : -1,
                        at,
                      );
                    }}
                  />
                </NotedScript>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {problem && problem !== "login" && <p className={styles.error}>{PROBLEMS[problem]}</p>}
      {(error || failed) && (
        <p className={styles.error}>{failed ? "확정하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요." : error}</p>
      )}
      <footer className={`${styles.footer} ${styles.reviewFooter}`}>
        <Button variant="ghost" onClick={onBack} disabled={confirming}>
          이전
        </Button>
        <Button variant="primary" onClick={confirm} disabled={confirming || slides.every((s) => !s.trim())}>
          완료
        </Button>
      </footer>
      {asking && (
        <FeedbackConsent
          onConfirm={() => {
            writeAiAgreed();
            void ask();
          }}
          onCancel={() => setAsking(false)}
        />
      )}
      {problem === "login" && (
        <LoginDialog backTo={location.pathname + location.search} failed={false} forUpload={false} onClose={() => setProblem(null)} />
      )}
    </div>
  );
}

/** 되돌리기 · 다시 하기, in one quiet bar as in a document editor. */
function DraftBar({ onUndo, onRedo }: { onUndo?: () => void; onRedo?: () => void }) {
  return (
    // Pressing a button keeps the cursor and the selection in the text.
    <div className={styles.bar} role="toolbar" aria-label="편집" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" aria-label="되돌리기" title="되돌리기 (Ctrl+Z)" onClick={onUndo} disabled={!onUndo}>
        <UndoIcon />
      </button>
      <button type="button" aria-label="다시 하기" title="다시 하기 (Ctrl+Y)" onClick={onRedo} disabled={!onRedo}>
        <RedoIcon />
      </button>
    </div>
  );
}

interface FieldProps {
  fieldRef: (el: HTMLDivElement | null) => void;
  label: string;
  text: string;
  marks: Mark[];
  onFocus: () => void;
  onCursor: (rect: DOMRect) => void;
  /** `letters`: plain typing or deleting, not a style, a paste or a line break. */
  onChange: (text: string, marks: Mark[], letters: boolean, at: number) => void;
}

/** One slide's text. The browser edits it; it is drawn again only when something else changed it (undo, a moved border). */
function DraftField({ fieldRef, label, text, marks, onFocus, onCursor, onChange }: FieldProps) {
  const own = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const field = own.current;
    if (!field) return;
    const now = readField(field);
    if (now.text !== text || JSON.stringify(now.marks) !== JSON.stringify(marks)) fillField(field, text, marks);
  }, [text, marks]);
  useEffect(() => {
    const field = own.current;
    field?.addEventListener("beforeinput", lineBreakOnEnter);
    return () => field?.removeEventListener("beforeinput", lineBreakOnEnter);
  }, []);

  return (
    <>
      <div
        ref={(el) => {
          own.current = el;
          fieldRef(el);
        }}
        className={styles.field}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        data-placeholder={text ? undefined : "대본을 입력해 주세요"}
        onInput={(e) => {
          const next = readField(e.currentTarget);
          const kind = (e.nativeEvent as InputEvent).inputType ?? "";
          onChange(next.text, next.marks, /^(insertText|insertCompositionText|deleteContent)/.test(kind), e.timeStamp);
        }}
        onFocus={onFocus}
        onPaste={pasteLetters}
        onDrop={(e) => e.preventDefault()}
        onKeyUp={(e) => {
          const range = e.key.startsWith("Arrow") && getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null;
          const rect = range?.getClientRects()[0];
          if (rect) onCursor(rect);
        }}
      />
      <ShortCaret fieldRef={own} />
      <StyleToolbar fieldRef={own} />
    </>
  );
}

/** Where a place in the text is in the field; `before`: at the start of what follows, not the end of what precedes. */
function pointAt(field: HTMLElement, offset: number, before = false): [Node, number] {
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let left = offset;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Text) {
      if (before ? left < node.length : left <= node.length) return [node, left];
      left -= node.length;
    } else if (node instanceof HTMLBRElement) {
      if (left === 0) return [node.parentNode!, [...node.parentNode!.childNodes].indexOf(node)];
      left--;
    }
  }
  return [field, field.childNodes.length];
}

/** The screen lines each sentence takes. */
function sentenceRows(field: HTMLElement, text: string): Row[][] {
  const box = field.getBoundingClientRect();
  const starts = segmentStarts(text);
  return splitScript(text).map((sentence, k) => {
    const range = document.createRange();
    range.setStart(...pointAt(field, starts[k], true));
    range.setEnd(...pointAt(field, starts[k] + sentence.length));
    const rows: Row[] = [];
    for (const r of range.getClientRects()) {
      if (!r.width) continue;
      const row = { top: r.top - box.top, bottom: r.bottom - box.top, left: r.left - box.left, right: r.right - box.left };
      const last = rows[rows.length - 1];
      if (last && row.top < last.bottom && row.bottom > last.top) {
        last.left = Math.min(last.left, row.left);
        last.right = Math.max(last.right, row.right);
      } else rows.push(row);
    }
    return rows;
  });
}

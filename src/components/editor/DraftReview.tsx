"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { saveAllSlideScripts, savePastedScript, saveScriptDraft, type ScriptDraft } from "@/lib/db";
import type { Mark, MarkStyle } from "@/lib/marks";
import { segmentStarts, splitScript } from "@/lib/scriptSegments";
import { moveSentences, type SentenceSpot } from "@/lib/scriptAlign";
import { Button } from "@/components/ui/Button";
import { CheckIcon, GripIcon, RedoIcon, UndoIcon } from "@/components/ui/Icons";
import { fillField, lineBreakOnEnter, pasteLetters, readField, STYLE_BUTTONS } from "./ScriptField";
import { ShortCaret } from "./ShortCaret";
import workspace from "./Workspace.module.css";
import styles from "./WholeScriptPanel.module.css";

const NO_MARKS: Mark[] = [];
/** Typing on one slide without a longer pause is undone in one go. */
const TYPING_PAUSE_MS = 1000;
const UNDO_STEPS = 100;
/** How far the handle must be pulled before anything moves, so a press or a slip changes nothing. */
const PULL_PX = 8;
/** Near the top or bottom of the script, dragging scrolls it. */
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
}

/**
 * The divided draft. It looks like the script itself, but headings and text are typed in
 * right where they stand, as in a document. Nothing pops up over the text: styles and undo
 * are in the bar on top, and the handle (six dots) a sentence is dragged by comes up beside
 * the sentence under the pointer.
 */
export function DraftReview({
  projectId,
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
}: DraftReviewProps) {
  const { slides, unsure } = value;
  const fields = useRef<(HTMLDivElement | null)[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The sentence the handle stands beside. */
  const [spot, setSpot] = useState<{ slide: number; sentence: number; top: number } | null>(null);
  /** What the handle would take along, or what was just moved. */
  const [tint, setTint] = useState<{ slide: number; top: number; height: number } | null>(null);
  /** While dragging: the sentences held, and where they would go (null: they stay). */
  const [drag, setDrag] = useState<{ slide: number; first: number; last: number; text: string } | null>(null);
  const [drop, setDrop] = useState<(SentenceSpot & { top: number }) | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const endDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => endDrag.current?.(), []);
  const [past, setPast] = useState<ScriptDraft[]>([]);
  const [future, setFuture] = useState<ScriptDraft[]>([]);
  const typing = useRef({ slide: -1, at: 0 });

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
    // Also with nothing focused: a sentence just moved can be taken back with Ctrl+Z.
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

  /** Puts the handle beside the sentence at this height; none there, no handle. */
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

  /** What the handle takes: its sentence, or all the selected ones when it is among them. */
  const held = (slide: number, sentence: number): [number, number] => {
    const field = fields.current[slide];
    const sel = getSelection();
    const range = sel?.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0) : null;
    if (!field || !range || !field.contains(range.commonAncestorContainer)) return [sentence, sentence];
    const starts = segmentStarts(slides[slide]);
    const picked = splitScript(slides[slide]).flatMap((s, k) => {
      const own = document.createRange();
      own.setStart(...pointAt(field, starts[k], true));
      own.setEnd(...pointAt(field, starts[k] + s.length));
      const apart =
        range.compareBoundaryPoints(Range.END_TO_START, own) >= 0 || range.compareBoundaryPoints(Range.START_TO_END, own) <= 0;
      return apart ? [] : [k];
    });
    return picked.includes(sentence) ? [picked[0], picked[picked.length - 1]] : [sentence, sentence];
  };

  const move = (slide: number, first: number, last: number, to: SentenceSpot) => {
    if (to.slide === slide && to.at >= first && to.at <= last + 1) return;
    const count = last - first + 1;
    const at = to.slide === slide && to.at > last ? to.at - count : to.at;
    flushSync(() => {
      setSpot(null);
      change({
        ...value,
        ...moveSentences(slides, value.marks ?? [], slide, first, last, to),
        unsure: unsure.filter((s) => s !== slide && s !== to.slide),
      });
    });
    onFocusSlide(to.slide);
    tintSentences(to.slide, at, at + count);
    return at;
  };

  /** ↑ ↓ on the handle: one sentence further, over to the next slide at the end of this one. */
  const moveByKey = (slide: number, sentence: number, by: -1 | 1) => {
    const [first, last] = held(slide, sentence);
    const count = splitScript(slides[slide]).length;
    const inside = by < 0 ? first > 0 : last < count - 1;
    const to = inside
      ? { slide, at: by < 0 ? first - 1 : last + 2 }
      : { slide: slide + by, at: by < 0 ? splitScript(slides[slide - 1] ?? "").length : 0 };
    if (slides[to.slide] === undefined) return;
    const at = move(slide, first, last, to);
    const field = fields.current[to.slide];
    const rows = field && at !== undefined ? sentenceRows(field, readField(field).text)[at] : undefined;
    if (at === undefined || !rows?.length) return;
    flushSync(() => setSpot({ slide: to.slide, sentence: at, top: rows[0].top }));
    const handle = document.querySelector<HTMLElement>("[data-handle]");
    handle?.focus({ preventScroll: true });
    handle?.scrollIntoView({ block: "nearest" });
  };

  /** The place between two sentences nearest to this height, on whichever slide is there. */
  const dropAt = (y: number): SentenceSpot & { top: number } => {
    const boxes = slides.map((_, i) => cardRefs.current[i]?.getBoundingClientRect());
    const slide = Math.max(0, boxes.findLastIndex((b) => b && b.top <= y));
    const field = fields.current[slide]!;
    const top = field.getBoundingClientRect().top;
    const lines = sentenceRows(field, slides[slide]).filter((rows) => rows.length);
    if (!lines.length) return { slide, at: 0, top: 2 };
    const start = (k: number) => lines[k][0].top;
    const end = (k: number) => lines[k][lines[k].length - 1].bottom;
    const next = lines.findIndex((_, k) => y - top < (start(k) + end(k)) / 2);
    if (next < 0) return { slide, at: lines.length, top: end(lines.length - 1) + 9 };
    return { slide, at: next, top: next ? (end(next - 1) + start(next)) / 2 : start(0) - 9 };
  };

  const startDrag = (e: React.PointerEvent<HTMLElement>, slide: number, sentence: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    // Keeps the selection: several selected sentences go together.
    e.preventDefault();
    const pane = scrollRef.current;
    if (!pane) return;
    const { pointerId, clientX, clientY } = e;
    const [first, last] = held(slide, sentence);
    const sentences = splitScript(slides[slide]);
    let [x, y] = [clientX, clientY];
    let pulling = false;
    let target: SentenceSpot | null = null;
    let frame = 0;

    const look = () => {
      if (ghost.current) ghost.current.style.transform = `translate(${x + 14}px, ${y + 10}px)`;
      const box = pane.getBoundingClientRect();
      const over = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      const at = over ? dropAt(y) : null;
      target = at && !(at.slide === slide && at.at >= first && at.at <= last + 1) ? at : null;
      setDrop((was) => (target && was?.slide === at!.slide && was.at === at!.at && was.top === at!.top ? was : target ? at : null));
    };
    const scroll = () => {
      const box = pane.getBoundingClientRect();
      const near = y < box.top + SCROLL_EDGE ? y - box.top - SCROLL_EDGE : y > box.bottom - SCROLL_EDGE ? y - box.bottom + SCROLL_EDGE : 0;
      if (near) {
        const was = pane.scrollTop;
        pane.scrollTop += Math.max(-14, Math.min(14, near / 5));
        if (pane.scrollTop !== was) look();
      }
      frame = requestAnimationFrame(scroll);
    };
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      [x, y] = [m.clientX, m.clientY];
      if (!pulling) {
        if (Math.hypot(x - clientX, y - clientY) < PULL_PX) return;
        pulling = true;
        const more = last > first ? ` 외 ${last - first}문장` : "";
        flushSync(() => {
          setTint(null);
          setDrag({ slide, first, last, text: sentences[first] + more });
        });
        tintSentences(slide, first, last + 1);
        frame = requestAnimationFrame(scroll);
      }
      look();
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("keydown", onKey, true);
      endDrag.current = null;
      if (!pulling) return;
      setDrag(null);
      setDrop(null);
      setTint(null);
      setSpot(null);
    };
    const onUp = (u: PointerEvent) => {
      if (u.pointerId !== pointerId) return;
      const to = target;
      finish();
      if (to) move(slide, first, last, to);
    };
    const onKey = (k: KeyboardEvent) => {
      // Nothing is typed or undone while a sentence is in the hand.
      k.preventDefault();
      k.stopPropagation();
      if (k.key === "Escape") finish();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("keydown", onKey, true);
    endDrag.current = finish;
  };

  // What was moved is shown for a moment.
  const shown = tint && !spot && !drag ? tint : null;
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setTint(null), 900);
    return () => clearTimeout(timer);
  }, [shown]);

  const confirm = async () => {
    setConfirming(true);
    setFailed(false);
    try {
      await saveAllSlideScripts(projectId, slides, value.marks);
      await saveScriptDraft(projectId, undefined);
      await savePastedScript(projectId, "");
      onConfirm(value);
    } catch {
      setFailed(true);
      setConfirming(false);
    }
  };

  const bar = <DraftBar onUndo={past.length ? undo : undefined} onRedo={future.length ? redo : undefined} />;

  return (
    <div className={`${styles.panel} ${drag ? styles.dragging : ""}`}>
      {drag &&
        createPortal(
          <div ref={ghost} className={styles.ghost} aria-hidden="true">
            {drag.text}
          </div>,
          document.body,
        )}
      {barSlot ? createPortal(bar, barSlot) : <div className={styles.barRow}>{bar}</div>}
      <div ref={scrollRef} className={workspace.scriptScroll} data-script-scroll>
        {value.byOrder && <p className={styles.note}>슬라이드에 글자가 없어 순서대로 나눴어요. 나뉜 곳을 확인해 주세요.</p>}
        <ol className={workspace.scriptList}>
          {slides.map((text, i) => (
            <li
              key={i}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className={`${workspace.section} ${i === current ? workspace.sectionActive : ""}`}
              onMouseMove={(e) => {
                if (!drag && !e.buttons && !(e.target as Element).closest("[data-handle]")) pointTo(i, e.clientX, e.clientY);
              }}
              onMouseLeave={() => {
                if (drag) return;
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
                  {unsure.includes(i) && (
                    <button
                      type="button"
                      className={styles.unsure}
                      title="확인했으면 눌러 주세요"
                      // Not a change to the text, so nothing to undo.
                      onClick={() => save({ ...value, unsure: unsure.filter((s) => s !== i) })}
                    >
                      첫 문장이 맞는지 확인해 주세요
                      <CheckIcon width={16} height={16} />
                    </button>
                  )}
                </div>
                <div className={styles.script}>
                  {tint?.slide === i && <span className={styles.tint} style={{ top: tint.top, height: tint.height }} />}
                  {drop?.slide === i && <span className={styles.drop} style={{ top: drop.top }} />}
                  {spot?.slide === i && (
                    <button
                      type="button"
                      data-handle
                      className={styles.handle}
                      style={{ top: spot.top }}
                      title="끌어서 옮기기"
                      aria-label="문장 옮기기. 위아래 화살표 키로도 옮길 수 있어요"
                      onPointerDown={(e) => startDrag(e, i, spot.sentence)}
                      onMouseEnter={() => {
                        const [first, last] = held(i, spot.sentence);
                        if (!drag) tintSentences(i, first, last + 1);
                      }}
                      onMouseLeave={() => {
                        if (!drag) setTint(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                        e.preventDefault();
                        moveByKey(i, spot.sentence, e.key === "ArrowUp" ? -1 : 1);
                      }}
                    >
                      <GripIcon width={18} height={18} />
                    </button>
                  )}
                  <DraftField
                    fieldRef={(el) => {
                      fields.current[i] = el;
                    }}
                    label={`${i + 1}번 슬라이드 대본`}
                    text={text}
                    marks={value.marks?.[i] ?? NO_MARKS}
                    onFocus={() => onFocusSlide(i)}
                    // With the arrow keys the handle follows the cursor, then Shift+Tab reaches it.
                    onCursor={(rect) => pointTo(i, rect.left, rect.top + rect.height / 2)}
                    onChange={(typed, marks, letters, at) => {
                      setSpot(null);
                      setTint(null);
                      change(
                        {
                          ...value,
                          slides: slides.map((s, k) => (k === i ? typed : s)),
                          marks: slides.map((_, k) => (k === i ? marks : (value.marks?.[k] ?? NO_MARKS))),
                          unsure: unsure.filter((s) => s !== i),
                        },
                        letters ? i : -1,
                        at,
                      );
                    }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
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
    </div>
  );
}

/** 되돌리기 · 다시 하기 | 굵게 · 기울임 · 밑줄, in one quiet bar as in a document editor. */
function DraftBar({ onUndo, onRedo }: { onUndo?: () => void; onRedo?: () => void }) {
  const [on, setOn] = useState<MarkStyle[]>([]);
  useEffect(() => {
    const look = () => {
      const inText = document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable;
      const next = inText ? STYLE_BUTTONS.map((b) => b.style).filter((s) => document.queryCommandState(s)) : [];
      setOn((was) => (was.join() === next.join() ? was : next));
    };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, []);

  return (
    // Pressing a button keeps the cursor and the selection in the text.
    <div className={styles.bar} role="toolbar" aria-label="편집" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" aria-label="되돌리기" title="되돌리기 (Ctrl+Z)" onClick={onUndo} disabled={!onUndo}>
        <UndoIcon />
      </button>
      <button type="button" aria-label="다시 하기" title="다시 하기 (Ctrl+Y)" onClick={onRedo} disabled={!onRedo}>
        <RedoIcon />
      </button>
      <span className={styles.barLine} />
      {STYLE_BUTTONS.map(({ style, label, key, Icon }) => (
        <button
          key={style}
          type="button"
          aria-label={label}
          title={`${label} (Ctrl+${key.toUpperCase()})`}
          aria-pressed={on.includes(style)}
          onClick={() => {
            document.execCommand(style);
            setOn(STYLE_BUTTONS.map((b) => b.style).filter((s) => document.queryCommandState(s)));
          }}
        >
          <Icon />
        </button>
      ))}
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

/** One slide's text. The browser edits it; it is drawn again only when something else changed it (undo, a moved sentence). */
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

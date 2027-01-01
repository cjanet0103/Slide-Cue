"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { fitParticle, fittedTo, nextBlank, type Feedback, type FeedbackNote, type Finding, type PlacedNote } from "@/lib/feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CheckIcon, CloseIcon, WandIcon } from "@/components/ui/Icons";
import { letterHeight } from "./ShortCaret";
import styles from "./Feedback.module.css";

/** Before the script first leaves this device: what goes and what doesn't. Which company it is stands in /privacy. */
export function FeedbackConsent({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog title="AI 피드백을 받을까요?" confirmLabel="피드백 받기" onConfirm={onConfirm} onCancel={onCancel}>
      <p>
        대본과 발표 정보를 AI 서버로 보내 분석해요. 발표 PDF와 녹음은 보내지 않아요.{" "}
        <Link href="/privacy" target="_blank" className={styles.details}>
          자세히 보기
        </Link>
      </p>
    </ConfirmDialog>
  );
}

const MET: Record<Finding["met"], string> = { yes: "충족", part: "일부", no: "부족", unseen: "대본 밖" };

function Findings({ title, list }: { title: string; list: Finding[] }) {
  if (!list.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {list.map((f, i) => (
          <li key={i}>
            <strong>
              {f.name}
              {f.points > 0 && <span>{f.points}점</span>}
            </strong>
            <span className={styles.met} data-met={f.met}>
              {MET[f.met]}
            </span>
            <p>{f.reason}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** On top of the draft: what the script holds of each thing it was looked at for. The rest stands beside the sentences. */
export function FeedbackSummary({ feedback }: { feedback: Feedback }) {
  const fitted = fittedTo(feedback);
  // Named in the line above already.
  const looked = fitted ? feedback.looked.filter((l) => l !== "청중" && l !== "발표 상황") : feedback.looked;
  return (
    <section className={styles.summary} aria-labelledby="feedback-title">
      <div data-fitted>
        <h2 id="feedback-title">
          <WandIcon width={22} height={22} />
          분석 결과
        </h2>
        {fitted && <p className={styles.fitted}>{fitted}</p>}
        <p className={styles.looked}>{looked.join(", ")}을 {looked.length > 1 && "함께 "}{fitted ? "봤어요." : "보고 분석했어요."}</p>
      </div>
      <Findings title={feedback.given ? "심사 기준" : "이런 발표에서 보통 보는 것"} list={feedback.criteria} />
      <Findings title="청중과 발표" list={feedback.talk} />
    </section>
  );
}

/** Narrower than this there is no room for notes beside the script: each goes under its sentence. */
const BESIDE_PX = 480;
/** Sets a sentence and its note apart from the script before and after them. */
const GAP_PX = 28;
/** The highlighter reaches this far past the letters, above and below, and to the sides. */
const MARK_PX = 4;

/**
 * One slide's script with its notes. A sentence and the note in the right margin beside it make
 * one block, set apart above and below; the sentences around it run the full width. In a narrow
 * pane the note stands right under its sentence instead. The text itself stays untouched (it is
 * one editing field): all of this is floats next to it, which its lines flow around.
 */
export function NotedScript({
  notes,
  text,
  pointAt,
  onKeep,
  onApply,
  children,
}: {
  notes: PlacedNote[];
  text: string;
  /** Where a place in the text is in the field; `before`: at the start of what follows it. */
  pointAt: (at: number, before?: boolean) => [Node, number] | null;
  onKeep: (note: FeedbackNote) => void;
  onApply: (note: FeedbackNote, wording: string) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const place = () => {
    const el = box.current;
    const field = el?.querySelector<HTMLElement>("[contenteditable]");
    if (!el || !field) return;
    const parts = ["hold", "gap", "side", "note", "rest"].map((name) => [...el.querySelectorAll<HTMLElement>(`[data-${name}]`)]);
    const beside = el.clientWidth >= BESIDE_PX;
    el.classList.toggle(styles.beside, beside);
    marks.current?.replaceChildren();
    if (!notes.length) return;
    /** The last letter's box, up to this place in the text. */
    const letterAt = (at: number) => {
      const point = pointAt(at);
      if (!point) return undefined;
      const range = document.createRange();
      range.setStart(point[0], Math.max(0, point[1] - 1));
      range.setEnd(...point);
      return [...range.getClientRects()].at(-1);
    };
    // Kept as tall while measuring, or the pane's scroll would be pulled up at its end.
    el.style.minHeight = `${el.offsetHeight}px`;
    const top = el.getBoundingClientRect().top;
    const line = parseFloat(getComputedStyle(field).lineHeight);
    /** Where this letter's screen line starts (-1) or ends (1); 1px more, so rounding never takes in the line before. */
    const lineAt = (at: number, edge: -1 | 1) => {
      const letter = letterAt(at);
      return letter ? (letter.top + letter.bottom + edge * line) / 2 - top + 1 : 0;
    };
    const show = (part: HTMLElement, height = "") => Object.assign(part.style, { display: "", height });
    // From the top down, each without those below it: a block moves only the lines after it.
    parts.flat().forEach((part) => (part.style.display = "none"));
    let above = 0;
    notes.forEach(({ start, end }, k) => {
      const [hold, gap, side, card, rest] = parts.map((list) => list[k]);
      const from = lineAt(start + 1, -1);
      show(hold, `${Math.max(0, from - above)}px`);
      // Not over the first line, nor right after another block.
      if (from - above > line / 2) show(gap, `${GAP_PX}px`);
      show(side, "0px");
      if (beside) show(card);
      const said = lineAt(end, 1);
      side.style.height = `${Math.max(0, said - (side.getBoundingClientRect().top - top))}px`;
      show(card);
      const area = card.getBoundingClientRect();
      const last = !text.slice(end).trim();
      above = Math.max(said, area.bottom - top) + (last ? 0 : GAP_PX);
      // Both columns reach down to where the block ends, so nothing starts beside the note.
      card.style.height = `${above - (area.top - top)}px`;
      if (beside) show(rest, `${above - said}px`);
    });
    el.style.minHeight = "";

    // The highlighter on the sentences, a piece per screen line, just as high as the letters. The
    // browser's own highlight (CSS.highlights) fills the whole line step in Safari, and the gap above a block.
    const origin = el.getBoundingClientRect();
    const height = letterHeight(field);
    for (const { start, end } of notes) {
      const rows: { left: number; right: number; bottom: number }[] = [];
      // Word by word, so the space at the end of a screen line stays bare.
      for (const word of text.slice(start, end).matchAll(/\S+/g)) {
        const from = pointAt(start + word.index, true);
        const to = pointAt(start + word.index + word[0].length);
        if (!from || !to) continue;
        const range = document.createRange();
        range.setStart(...from);
        range.setEnd(...to);
        for (const { left, right, bottom } of range.getClientRects()) {
          if (right - left < 1) continue;
          const row = rows.at(-1);
          if (row && Math.abs(bottom - row.bottom) < height / 2) {
            row.left = Math.min(row.left, left);
            row.right = Math.max(row.right, right);
            row.bottom = Math.max(row.bottom, bottom);
          } else rows.push({ left, right, bottom });
        }
      }
      for (const row of rows) {
        const mark = document.createElement("span");
        mark.className = styles.mark;
        mark.style.left = `${row.left - origin.left - MARK_PX}px`;
        mark.style.top = `${row.bottom - origin.top - height - MARK_PX}px`;
        mark.style.width = `${row.right - row.left + 2 * MARK_PX}px`;
        mark.style.height = `${height + 2 * MARK_PX}px`;
        marks.current?.append(mark);
      }
    }
  };
  const latest = useRef(place);
  useLayoutEffect(() => {
    latest.current = place;
    place();
  }, [notes, text]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Lines break elsewhere when the pane or the font changes.
    const watch = new ResizeObserver(() => latest.current());
    watch.observe(el);
    // A note grows while its sentence is written.
    el.querySelectorAll("[data-note] > div").forEach((card) => watch.observe(card));
    const fonts = () => latest.current();
    document.fonts.addEventListener("loadingdone", fonts);
    return () => {
      watch.disconnect();
      document.fonts.removeEventListener("loadingdone", fonts);
    };
  }, [notes]);

  return (
    <div ref={box} className={styles.script}>
      <div ref={marks} aria-hidden="true" />
      {notes.map(({ note }) => (
        <NoteFloat key={note.id} note={note} onKeep={() => onKeep(note)} onApply={(wording) => onApply(note, wording)} />
      ))}
      {children}
    </div>
  );
}

function NoteFloat({ note, onKeep, onApply }: { note: FeedbackNote; onKeep: () => void; onApply: (wording: string) => void }) {
  /** The suggestion being made one's own before it goes into the script. */
  const [typed, setTyped] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** What stands after the blank being filled. */
  const after = useRef<string | null>(null);
  const toBlank = (text: string) => {
    const blank = nextBlank(text, note.original);
    after.current = blank && text.slice(blank[1]);
    if (blank) field.current?.setSelectionRange(...blank);
    field.current?.focus();
    return blank !== null;
  };
  const open = () => {
    flushSync(() => setTyped(note.suggestion));
    if (!toBlank(note.suggestion)) field.current?.setSelectionRange(note.suggestion.length, note.suggestion.length);
  };
  /** Goes on to the next blank; only a sentence without any goes into the script. */
  const next = () => {
    if (!typed?.trim()) return;
    const rest = after.current;
    const filled = rest && typed.endsWith(rest) ? typed.slice(0, -rest.length) : null;
    const fitted = filled === null ? typed : filled + fitParticle(filled, rest!);
    flushSync(() => setTyped(fitted));
    if (!toBlank(fitted)) onApply(fitted.trim());
  };
  return (
    <>
      <span data-hold className={styles.hold} />
      <span data-gap className={styles.gap} />
      <span data-side className={styles.side} />
      <div data-note className={styles.note} role="group" aria-label={note.problem}>
        <div className={styles.card}>
          <p className={styles.about}>{note.about}</p>
          <p className={styles.problem}>{note.problem}</p>
          <p className={styles.advice}>{note.advice}</p>
          {typed === null ? (
            <>
              <p className={styles.suggestion}>{note.suggestion}</p>
              <div className={styles.answers}>
                <Button variant="accept" onClick={open}>
                  대본에 반영
                </Button>
                <button type="button" className={styles.close} aria-label="이 의견 닫기" title="닫기" onClick={onKeep}>
                  <CloseIcon width={18} height={18} />
                </button>
              </div>
            </>
          ) : (
            <div className={styles.edit}>
              <textarea
                ref={field}
                className={styles.wording}
                value={typed}
                rows={Math.max(2, Math.ceil(typed.length / 18))}
                aria-label="대본에 넣을 문장"
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Escape") setTyped(null);
                  if (e.key !== "Enter" || e.shiftKey) return;
                  e.preventDefault();
                  next();
                }}
              />
              <div className={styles.rounds}>
                <button type="button" className={styles.round} aria-label="취소" title="취소" onClick={() => setTyped(null)}>
                  <CloseIcon />
                </button>
                <button
                  type="button"
                  className={`${styles.round} ${styles.accept}`}
                  aria-label="이 문장으로 반영"
                  title={nextBlank(typed, note.original) ? "다음 빈칸 채우기" : "이 문장으로 반영"}
                  disabled={!typed.trim()}
                  onClick={next}
                >
                  <CheckIcon />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <span data-rest className={styles.rest} />
    </>
  );
}

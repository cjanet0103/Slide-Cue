"use client";

import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import { linePath } from "@/lib/linePath";
import { sliceMarks, stylesAt, type Mark } from "@/lib/marks";
import { segmentStarts, splitScript } from "@/lib/scriptSegments";
import { markCss, StyledText } from "./StyledText";
import { useLineBreaks } from "./useLineBreaks";
import styles from "./TrackedScript.module.css";

interface Props {
  text: string;
  /** Bold / italic / underline in it. */
  marks?: Mark[];
  /** Phrase being spoken. */
  current: number;
  /** Last spoken character in that phrase (string index; -1 = not started). */
  charIndex: number;
  /** Click a phrase to correct the position. */
  onSelect?: (index: number) => void;
  /** Start with the line already at charIndex instead of growing to it (the landing page's still frame). */
  drawn?: boolean;
}

/** Words and the spaces between them. keep-all still breaks "30%로" after the %, so each word is a block. */
const splitWords = (text: string) => text.split(/(\s+)/);

/** One line of script, as in the CSS; a blank line in the script takes this much. */
const blankLines = (n: number) => `calc(${n} * (2.1 * var(--text-script) + 4px))`;

/** The script's phrases, each with its own marks and the blank lines the presenter left above it. */
const splitMarked = (text: string, marks: Mark[]) => {
  const starts = segmentStarts(text);
  return splitScript(text).map((seg, i, segs) => {
    const from = i ? starts[i - 1] + segs[i - 1].length : 0;
    const breaks = text.slice(from, starts[i]).split("\n").length - 1;
    const blank = Math.max(0, i ? breaks - 1 : breaks);
    return {
      seg,
      marks: sliceMarks(marks, starts[i], starts[i] + seg.length),
      space: blank ? { marginTop: blankLines(blank) } : undefined,
    };
  });
};

/** A phrase that isn't being spoken, laid out exactly like the one that is. */
const PlainPhrase = memo(function PlainPhrase({ text, marks, breaks }: { text: string; marks: Mark[]; breaks: number[] }) {
  return splitWords(text).map((word, i, words) => {
    const from = words.slice(0, i).join("").length;
    const styled = <StyledText text={word} marks={sliceMarks(marks, from, from + word.length)} />;
    return i % 2 ? (
      <Fragment key={i}>
        {styled}
        {breaks.includes(from + word.length) && <br />}
      </Fragment>
    ) : (
      <span key={i} className={styles.word}>
        {styled}
      </span>
    );
  });
});

const NO_MARKS: Mark[] = [];
const NO_BREAKS: number[] = [];

/** The script when not following: the same layout, so starting a rehearsal moves nothing. */
export function ScriptLines({ text, marks }: { text: string; marks: Mark[] }) {
  const phrases = useMemo(() => splitMarked(text, marks), [text, marks]);
  const [listRef, breaks] = useLineBreaks<HTMLDivElement>(phrases);
  return (
    <div className={styles.list} ref={listRef}>
      {phrases.map(({ seg, marks: own, space }, i) => (
        <div key={i} className={`${styles.phrase} ${styles.still}`} style={space}>
          <PlainPhrase text={seg} marks={own} breaks={breaks[i] ?? NO_BREAKS} />
        </div>
      ))}
    </div>
  );
}

/**
 * The other slides' scripts while following, so nothing changes size when a slide becomes current.
 * memo: the editor renders again on every recognized word, and drawing every slide's script
 * each time froze the screen for up to 0.2 s. Clicks are handled by the parent, so props stay the same.
 */
export const WaitingScript = memo(function WaitingScript({
  text,
  marks,
  past,
}: {
  text: string;
  marks: Mark[];
  past: boolean;
}) {
  const phrases = useMemo(() => splitMarked(text, marks), [text, marks]);
  const [listRef, breaks] = useLineBreaks<HTMLOListElement>(phrases);
  return (
    <ol className={styles.list} aria-label="대본 구절" ref={listRef}>
      {phrases.map(({ seg, marks: own, space }, i) => (
        <li key={i} style={space}>
          <button type="button" className={`${styles.phrase} ${past ? styles.past : ""}`}>
            <PlainPhrase text={seg} marks={own} breaks={breaks[i] ?? NO_BREAKS} />
          </button>
        </li>
      ))}
    </ol>
  );
});

/**
 * The script while tracking. The phrase being spoken stands in a soft box, and a
 * line in the key colour grows along the box's bottom edge under the words said so
 * far, with the star at its end. What was said is pale grey, this phrase black, the next ones grey.
 */
export function TrackedScript({ text, marks = NO_MARKS, current, charIndex, onSelect, drawn }: Props) {
  const segments = useMemo(() => splitMarked(text, marks), [text, marks]);
  const [listRef, breaks] = useLineBreaks<HTMLOListElement>(segments);
  const currentRef = useRef<HTMLButtonElement>(null);
  const centred = useRef(false);

  // On to a later phrase: the star first runs quickly to the end of this one, however much of it is left,
  // also when some are skipped (the user, 2027-01-02: leaving from the middle looked unfinished). Back at once.
  const [shownIndex, setShownIndex] = useState(current);
  const [prevCurrent, setPrevCurrent] = useState(current);
  if (current !== prevCurrent) {
    setPrevCurrent(current);
    if (current < shownIndex) setShownIndex(current);
  }
  const finishing = shownIndex !== current;
  const shown = shownIndex;

  // Keep the slide's title and script together in the middle, level with the slide
  // picture; a script too long to show whole keeps the spoken phrase there instead.
  // The first slides simply start at the top: there is nothing above to scroll to.
  // In full screen it is always the spoken phrase, from the first one on (the user, 2027-01-02).
  useEffect(() => {
    const el = currentRef.current;
    const box = el?.closest("[data-script-scroll]") as HTMLElement | null;
    if (!el || !box) return;
    const center = (behavior: ScrollBehavior) => {
      const pane = (box.closest("section") ?? box).getBoundingClientRect();
      const middle = pane.top + pane.height / 2;
      // Room above and below the middle that is really visible.
      const room = 2 * (middle - box.getBoundingClientRect().top);
      const card = el.closest("ol")?.closest("li");
      const byLine = box.dataset.scriptScroll === "line";
      const whole = !byLine && card && card.getBoundingClientRect().height <= room ? card : el;
      const r = whole.getBoundingClientRect();
      // A phrase taller than the pane starts with its first line; the next ones come as they are read (SpokenPhrase).
      const half = Math.min(r.height, pane.height - 2 * TINT) / 2;
      box.scrollTo({ top: box.scrollTop + r.top + half - middle, behavior });
    };
    // Full screen shows one slide's script: a new slide's stands there at once, without rolling back through it.
    center(centred.current || box.dataset.scriptScroll !== "line" ? "smooth" : "instant");
    centred.current = true;
    // The pane got taller or lower: the phrase stays in its middle. The observer's first call is no change.
    let height = box.clientHeight;
    const resized = new ResizeObserver(() => {
      if (box.clientHeight === height) return;
      height = box.clientHeight;
      center("instant");
    });
    resized.observe(box);
    return () => resized.disconnect();
  }, [shown]);

  if (segments.length === 0) return <p className={styles.empty}>연결된 대본 없음</p>;

  return (
    <ol className={styles.list} aria-label="대본 구절" ref={listRef}>
      {segments.map(({ seg, marks: own, space }, i) => (
        <li key={i} style={space}>
          <button
            ref={i === shown ? currentRef : undefined}
            type="button"
            className={`${styles.phrase} ${i === shown ? styles.now : i < shown ? styles.past : ""}`}
            aria-current={i === shown ? "true" : undefined}
            onClick={() => {
              if (!onSelect) return;
              setShownIndex(i); // a correction by hand: at once
              onSelect(i);
            }}
          >
            {i === shown ? (
              <SpokenPhrase
                key={`${i}:${seg}`}
                text={seg}
                marks={own}
                breaks={breaks[i] ?? NO_BREAKS}
                target={finishing ? Infinity : charIndex}
                onFinished={finishing ? () => setShownIndex(current) : undefined}
                drawn={drawn}
              />
            ) : (
              <PlainPhrase text={seg} marks={own} breaks={breaks[i] ?? NO_BREAKS} />
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

/**
 * Motion, drawn every animation frame (no stepping), so the line grows and the
 * star glides continuously.
 * Words are recognized in bursts, 0.3-0.9 s apart. The star closes the gap in about
 * CATCH_UP_S and changes speed softly (SPEED_EASE_S), so it is still gliding when the
 * next burst comes instead of darting, stopping and darting again. On a real recording's
 * timing 29 stops became 6, for 0.1 s more delay; a slower catch-up lags too much.
 * Finishing a phrase takes at most about 0.4 s: the next one is already being said (the user: 사삭).
 */
const CATCH_UP_S = 0.3;
const SPEED_EASE_S = 0.08;
const MIN_SPEED = 2; // characters per second
const FINISH_S = 0.12;
const FINISH_MIN_SPEED = 30;
/** Spin: one turn per 2.4 s while moving, easing in and out of motion. */
const SPIN_DEG_PER_S = 150;
const SPIN_EASE = 6; // per second; higher = quicker start/stop
/** Star size. */
const STAR = 16;
/** Progress line: the bottom edge of the box around the phrase, so it bends up round its corners. */
const LINE = 4;
/** The box's corners (--rounded-md). */
const CORNER = 8;
/** Gap between the end of the line and the star ahead of it. */
const STAR_GAP = 3;
/** Box around the phrase: left and right, above the text, and between the text and the line. */
const TINT = 12;
const TINT_TOP = 9;
const TINT_BOTTOM = 6;
/** Gap between the tint and the star waiting on its left. */
const WAIT_GAP = 5;

type Box = { left: number; right: number; top: number; bottom: number };
/** One screen line of the phrase: its box and its last character. */
type Row = Box & { to: number };

/**
 * The phrase being spoken, with the progress line and the star.
 * The star moves smoothly up to the last recognized word — never beyond it —
 * spinning slowly in one direction while it moves, and both stop when speech
 * stops. The line is the trail it leaves. Drawn as an overlay, so the text and
 * line spacing never move.
 */
function SpokenPhrase({
  text,
  marks,
  breaks,
  target,
  onFinished,
  drawn = false,
}: {
  text: string;
  marks: Mark[];
  /** Where a new screen line starts (string indexes). */
  breaks: number[];
  target: number;
  /** Set while finishing the phrase: called once the star reaches the end. */
  onFinished?: () => void;
  drawn?: boolean;
}) {
  // Characters with their string index (target is a string index).
  const chars = Array.from(text).reduce<{ ch: string; at: number }[]>((acc, ch) => {
    const prev = acc[acc.length - 1];
    acc.push({ ch, at: prev ? prev.at + prev.ch.length : 0 });
    return acc;
  }, []);
  // Goal in characters completed (0 = not started, chars.length = whole phrase).
  const targetPos = chars.findIndex((c) => c.at >= target);
  const goal = target < 0 ? 0 : targetPos < 0 ? chars.length : targetPos + 1;
  // To the end at once: the next phrase or the next slide is waiting.
  const hurry = target === Infinity;

  const rootRef = useRef<HTMLSpanElement>(null);
  const backRef = useRef<HTMLSpanElement>(null);
  const starRef = useRef<HTMLSpanElement>(null);
  const spinRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const goalRef = useRef(goal);
  const hurryRef = useRef(hurry);
  const finishRef = useRef(onFinished);
  useEffect(() => {
    finishRef.current = onFinished;
    hurryRef.current = hurry;
  });

  // Animation state, kept outside React so each frame only touches styles.
  const anim = useRef({
    pos: drawn ? goal : 0,
    speed: 0,
    angle: 0,
    spin: 0,
    last: 0,
    frame: 0,
    boxes: [] as Box[],
    rows: [] as Row[],
    said: 0,
    row: null as Row | null,
    done: false,
  });
  const kickRef = useRef<() => void>(() => {});
  const placeRef = useRef<() => void>(() => {});

  useEffect(() => {
    const root = rootRef.current;
    const back = backRef.current;
    const star = starRef.current;
    const spin = spinRef.current;
    if (!root || !back || !star || !spin) return;
    const a = anim.current;

    const measure = () => {
      const base = root.getBoundingClientRect();
      a.boxes = charRefs.current.map((el) => {
        const r = el?.getBoundingClientRect();
        return r
          ? { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top, bottom: r.bottom - base.top }
          : { left: 0, right: 0, top: 0, bottom: 0 };
      });
      // Whole screen lines, so digits and Latin letters (another font) don't change their height.
      a.rows = [];
      a.boxes.forEach((b, k) => {
        if (b.right <= b.left) return; // a space at the end of a screen line
        const row = a.rows[a.rows.length - 1];
        if (row && b.top < row.bottom - 8) {
          row.right = Math.max(row.right, b.right);
          row.top = Math.min(row.top, b.top);
          row.bottom = Math.max(row.bottom, b.bottom);
          row.to = k;
        } else a.rows.push({ ...b, to: k });
      });
    };

    const draw = () => {
      const boxes = a.boxes;
      if (a.rows.length === 0) return;
      // The character being drawn and how far into it the line has reached.
      const i = a.pos <= 0 ? 0 : Math.min(boxes.length - 1, Math.ceil(a.pos) - 1);
      const f = a.pos <= 0 ? 0 : Math.min(1, a.pos - i);
      const at = boxes[i];

      const found = a.rows.findIndex((row) => i <= row.to);
      const r = found < 0 ? a.rows.length - 1 : found;
      const now = a.rows[r];
      // At the end of a screen line the star stays inside the tint.
      const endX = Math.min(at.left + f * (at.right - at.left), now.right + TINT - STAR - STAR_GAP - 2);
      if (now !== a.row) {
        const pane = root.closest<HTMLElement>("[data-script-scroll]");
        if (a.row && pane && root.offsetHeight > pane.clientHeight) {
          const down = root.getBoundingClientRect().top + (now.top + now.bottom) / 2 - pane.getBoundingClientRect().top;
          pane.scrollBy({ top: down - pane.clientHeight / 2, behavior: "smooth" });
        }
        a.row = now;
        const from = r > 0 ? a.rows[r - 1].to : -1;
        charRefs.current.forEach((el, k) => el?.classList.toggle(styles.current, k > from && k <= now.to));
      }
      // Letters turn grey as the line passes under them (only the colour changes, so nothing moves).
      for (; a.said < Math.floor(a.pos); a.said++) charRefs.current[a.said]?.classList.add(styles.said);

      // Star ahead of the line, like a full stop after the spoken character:
      // on the line's height, a small gap after the line's end (on a new screen
      // line it simply appears there).
      let x = endX + STAR_GAP;
      let y = now.bottom + TINT_BOTTOM + LINE / 2 - STAR / 2;
      // Not started yet: the star waits outside the tint, on its left at mid
      // height ("this phrase starts here"), and slides in over the first character.
      const t = Math.min(1, Math.max(0, a.pos));
      if (t < 1) {
        const waitX = now.left - TINT - WAIT_GAP - STAR;
        const waitY = (now.top + now.bottom) / 2 - STAR / 2;
        x = waitX + (x - waitX) * t;
        y = waitY + (y - waitY) * t;
      }
      star.style.transform = `translate(${x}px, ${y}px)`;

      // One box around the whole phrase, however many screen lines it takes, and a line per screen
      // line: only the one being read shows. Each starts at the box's left edge, bending round the corner.
      while (back.children.length < a.rows.length + 1) back.appendChild(document.createElement("span"));
      while (back.children.length > a.rows.length + 1) back.lastElementChild?.remove();
      const left = Math.min(...a.rows.map((row) => row.left)) - TINT;
      const right = Math.max(...a.rows.map((row) => row.right)) + TINT;
      const top = a.rows[0].top - TINT_TOP;
      const bottom = a.rows[a.rows.length - 1].bottom + TINT_BOTTOM + LINE;
      const lineEnd = a.pos <= 0 ? left : x - STAR_GAP;
      const place = (node: Element, name: string, l: number, t: number, w: number, h: number) => {
        const el = node as HTMLSpanElement;
        el.className = name;
        el.style.left = `${l}px`;
        el.style.top = `${t}px`;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        return el;
      };
      place(back.children[0], styles.tint, left, top, right - left, bottom - top);
      a.rows.forEach((row, k) => {
        const height = row.bottom + TINT_BOTTOM + LINE - top;
        const el = place(back.children[k + 1], k === r ? styles.line : `${styles.line} ${styles.away}`, left, top, right - left, height);
        // Up to the star on the line being read, all of an earlier one, nothing of a later one.
        const end = k < r ? row.right : k > r ? left : Math.max(left, lineEnd);
        el.style.clipPath = linePath(height, CORNER, LINE, end - left);
      });
      spin.style.transform = `rotate(${a.angle}deg)`;
    };

    const tick = (now: number) => {
      const dt = a.last ? Math.min(0.05, (now - a.last) / 1000) : 0;
      a.last = now;
      const gap = goalRef.current - a.pos;
      const moving = gap > 0;
      if (moving) {
        if (hurryRef.current) a.speed = Math.max(FINISH_MIN_SPEED, gap / FINISH_S);
        else a.speed += (Math.max(MIN_SPEED, gap / CATCH_UP_S) - a.speed) * Math.min(1, dt / SPEED_EASE_S);
        a.pos = Math.min(goalRef.current, a.pos + a.speed * dt);
        // Land exactly on the goal instead of creeping toward it.
        if (goalRef.current - a.pos < 0.01) a.pos = goalRef.current;
      } else a.speed = 0;
      // Spin speed eases toward its target, so starting and stopping are soft.
      a.spin += ((moving ? SPIN_DEG_PER_S : 0) - a.spin) * Math.min(1, SPIN_EASE * dt);
      a.angle = (a.angle + a.spin * dt) % 360;
      draw();

      // Finishing a phrase: move the emphasis on as soon as the star arrives.
      if (!a.done && finishRef.current && a.pos >= a.boxes.length) {
        a.done = true;
        finishRef.current();
      }

      if (moving || a.spin > 1) {
        a.frame = requestAnimationFrame(tick);
      } else {
        a.frame = 0;
        a.last = 0;
        a.spin = 0;
      }
    };

    kickRef.current = () => {
      if (!a.frame) a.frame = requestAnimationFrame(tick);
    };

    placeRef.current = () => {
      measure();
      a.row = null;
      draw();
    };
    placeRef.current();
    kickRef.current();
    const ro = new ResizeObserver(() => placeRef.current());
    ro.observe(root);
    // Late-loading fonts change letter widths without changing the box.
    let gone = false;
    document.fonts.ready.then(() => {
      if (!gone) placeRef.current();
    });
    return () => {
      gone = true;
      ro.disconnect();
      cancelAnimationFrame(a.frame);
      a.frame = 0;
      a.last = 0;
    };
  }, []);

  // Other line breaks move the words even when the phrase keeps its size.
  const breaksKey = breaks.join();
  useEffect(() => placeRef.current(), [breaksKey]);

  // New recognized position (or finishing): move toward it.
  const finishing = !!onFinished;
  useEffect(() => {
    goalRef.current = goal;
    if (finishing) anim.current.done = false;
    kickRef.current();
  }, [goal, finishing, hurry]);

  return (
    <span ref={rootRef} className={styles.spoken}>
      <span ref={backRef} className={styles.back} aria-hidden="true" />
      {splitWords(text).map((word, w, words) => {
        const before = words.slice(0, w).join("");
        const from = Array.from(before).length;
        return (
          <span key={w} className={w % 2 ? undefined : styles.word}>
            {Array.from(word).map((ch, k) => (
              <span
                key={k}
                style={markCss(stylesAt(marks, chars[from + k].at))}
                ref={(el) => {
                  charRefs.current[from + k] = el;
                }}
              >
                {ch}
              </span>
            ))}
            {w % 2 === 1 && breaks.includes(before.length + word.length) && <br />}
          </span>
        );
      })}
      <span ref={starRef} className={styles.star} aria-hidden="true">
        <span ref={spinRef} className={styles.spin}>
          <StarIcon />
        </span>
      </span>
    </span>
  );
}

/** The star of the logo. */
function StarIcon() {
  return (
    <svg width={STAR} height={STAR} viewBox="-16.4 -16.4 32.8 32.8" aria-hidden="true">
      <path fill="var(--color-primary)" d={SYMBOL_PATH} />
    </svg>
  );
}

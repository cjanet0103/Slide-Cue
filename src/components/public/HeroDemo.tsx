"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./Public.module.css";

/*
 * The hero scene: only the script being followed, as in the app.
 * The text is laid out once and never changes (only colours do), so nothing
 * shifts; the mint line and the star are an overlay measured from the text,
 * placed the way TrackedScript places them: the line a fixed gap under each
 * text line, the star centred on the line just after its end. Motion uses the
 * app's constants (closes the gap in ~0.18 s, never slower than 14 chars/s,
 * spins at 150°/s while moving). Speech is simulated a word at a time.
 */
const PHRASES = [
  "안녕하세요, 이력서 작성 서비스 스크리비의 김민지입니다.",
  "국내 취업 준비생은 약 40만 명이고, 그중 해외 지원을 준비하는 학생은 해마다 늘고 있습니다.",
  "하지만 한국식 자기소개서와 해외 이력서는 쓰는 방식이 완전히 다릅니다.",
  "저희는 경험을 몇 줄 메모하는 것만으로 지원할 직무에 맞는 이력서를 만들어 드립니다.",
  "지금부터 어떻게 작동하는지 보여드리겠습니다.",
];

const WORD_MS = 430;
const PHRASE_GAP_MS = 650;
const LOOP_HOLD_MS = 2600;
const CATCH_UP_S = 0.18;
const MIN_SPEED = 14;
const SPIN_DEG_S = 150;
const LINE_GAP = 6; // px under the text box
const STAR_GAP = 3; // px after the line end
const WAIT_GAP = 10; // px left of a sentence before it starts

const wordEnds = (p: string) => [...p.matchAll(/\S+/g)].map((m) => (m.index ?? 0) + m[0].length);
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// Still frame (no JavaScript / reduced motion): partway through the 2nd sentence.
const STILL = { phrase: 1, chars: wordEnds(PHRASES[1])[4] };

interface Seg {
  left: number;
  top: number;
  width: number;
}

export function HeroDemo() {
  const [phrase, setPhrase] = useState(STILL.phrase);
  const [target, setTarget] = useState(STILL.chars);
  const [elapsed, setElapsed] = useState(0);
  const [overlay, setOverlay] = useState<{ segs: Seg[]; star: { x: number; y: number } | null }>({ segs: [], star: null });
  const wrapRef = useRef<HTMLDivElement>(null);
  const phraseRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const starRef = useRef<HTMLSpanElement>(null);
  const motion = useRef({ shown: STILL.chars, angle: 0, spin: 0 });
  const latest = useRef({ phrase: STILL.phrase });

  // Line segments + star position for `shown` characters of the current phrase.
  const measure = (p: number, shown: number) => {
    const wrap = wrapRef.current;
    const el = phraseRefs.current[p];
    const text = el?.firstChild;
    if (!wrap || !el || !text) return;
    const box = wrap.getBoundingClientRect();
    const len = (text.textContent ?? "").length;
    if (shown <= 0.01) {
      const r = el.getClientRects()[0];
      if (r) setOverlay({ segs: [], star: { x: r.left - box.left - WAIT_GAP, y: r.top - box.top + r.height / 2 } });
      return;
    }
    const full = Math.min(Math.floor(shown), len);
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, Math.max(full, 1));
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5);
    if (rects.length === 0) return;
    // Height comes from the sentence's own line boxes, not each glyph run: digits and
    // Latin (Inter) and Korean (Noto Sans KR) have different glyph boxes, which made
    // the star rise and fall as it passed "40만". One segment per text line.
    const lines = [...el.getClientRects()];
    const lineOf = (r: DOMRect) =>
      lines.find((l) => r.top + r.height / 2 >= l.top && r.top + r.height / 2 <= l.bottom) ?? r;
    const byLine = new Map<number, Seg>();
    for (const r of rects) {
      const l = lineOf(r);
      const top = Math.round(l.bottom - box.top + LINE_GAP);
      const seg = byLine.get(top);
      if (seg) {
        const right = Math.max(seg.left + seg.width, r.right - box.left);
        seg.left = Math.min(seg.left, r.left - box.left);
        seg.width = right - seg.left;
      } else {
        byLine.set(top, { left: r.left - box.left, top, width: r.width });
      }
    }
    const segs = [...byLine.values()].sort((a, b) => a.top - b.top);
    // part of the next character, when it sits on the same line
    const frac = shown - full;
    if (frac > 0 && full < len) {
      range.setStart(text, full);
      range.setEnd(text, full + 1);
      const next = range.getBoundingClientRect();
      const last = segs[segs.length - 1];
      if (Math.round(lineOf(next).bottom - box.top + LINE_GAP) === last.top) last.width += next.width * frac;
    }
    const last = segs[segs.length - 1];
    setOverlay({ segs, star: { x: last.left + last.width + STAR_GAP, y: last.top + 1.5 } });
  };

  // Simulated recognition: one word at a time, a breath between sentences, then loop.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let p = STILL.phrase;
    let w = 4;
    let timer: number;
    const step = () => {
      const ends = wordEnds(PHRASES[p]);
      let wait = WORD_MS;
      if (w < ends.length - 1) {
        w += 1;
        setTarget(ends[w]);
      } else {
        p = p < PHRASES.length - 1 ? p + 1 : 0;
        w = -1;
        motion.current.shown = 0;
        latest.current.phrase = p;
        setPhrase(p);
        setTarget(0);
        wait = p === 0 ? LOOP_HOLD_MS : PHRASE_GAP_MS;
      }
      timer = window.setTimeout(step, wait);
    };
    timer = window.setTimeout(step, 700);
    const tick = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(tick);
    };
  }, []);

  // Glide toward the target every frame; spin the star while moving.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const m = motion.current;
      const gap = target - m.shown;
      const moving = Math.abs(gap) > 0.01;
      if (moving) {
        const speed = Math.max(MIN_SPEED, Math.abs(gap) / CATCH_UP_S);
        m.shown += Math.sign(gap) * Math.min(Math.abs(gap), speed * dt);
        measure(latest.current.phrase, m.shown);
      } else if (m.shown !== target) {
        m.shown = target;
        measure(latest.current.phrase, m.shown);
      }
      m.spin += ((moving ? SPIN_DEG_S : 0) - m.spin) * Math.min(1, dt * 6);
      m.angle = (m.angle + m.spin * dt) % 360;
      if (starRef.current) starRef.current.style.rotate = `${m.angle}deg`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  // First paint, sentence changes and resizes: place line and star from the text.
  useLayoutEffect(() => {
    measure(phrase, motion.current.shown);
    const onResize = () => measure(latest.current.phrase, motion.current.shown);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [phrase]);

  return (
    <div className={styles.demo} aria-label="연습 화면 예시: 말하는 대로 대본에 표시가 따라가요">
      <div className={styles.demoBar} aria-hidden="true">
        <span className={styles.demoDot} />
        <span>연습 중</span>
        <strong>{clock(158 + elapsed)}</strong>
        <span className={styles.demoSep} />
        <span>슬라이드</span>
        <strong>{clock(31 + elapsed)}</strong>
      </div>
      <div ref={wrapRef} className={styles.demoScript} aria-hidden="true">
        <p className={styles.demoText}>
          {PHRASES.map((p, i) => (
            <span key={i}>
              <span
                ref={(el) => {
                  phraseRefs.current[i] = el;
                }}
                className={`${styles.demoPhrase} ${i < phrase ? styles.demoDone : i === phrase ? styles.demoNow : styles.demoNext}`}
              >
                {p}
              </span>
              {i < PHRASES.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
        {overlay.segs.map((s, i) => (
          <span key={i} className={styles.demoLine} style={{ left: s.left, top: s.top, width: s.width }} />
        ))}
        <span
          ref={starRef}
          className={styles.demoStar}
          style={overlay.star ? { left: overlay.star.x, top: overlay.star.y } : { opacity: 0 }}
        >
          ✱
        </span>
      </div>
    </div>
  );
}

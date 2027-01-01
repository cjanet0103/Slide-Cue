"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { unsupportedReason } from "@/lib/speech";
import { Button } from "@/components/ui/Button";
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from "@/components/ui/Icons";
import { STYLE_BUTTONS } from "./StyleToolbar";
import toolbar from "./StyleToolbar.module.css";
import { TrackedScript } from "./TrackedScript";
import styles from "./HowTo.module.css";

export type HowToStep = "mic" | "script" | "edit" | "runs" | "move" | "ai" | "found";
/** With a confirmed script, in the order it is used. */
export const DECK_STEPS: HowToStep[] = ["edit", "mic", "script", "runs"];
/** On the divided draft, when the arrows and the AI button are there for the first time (SEEUN, 2027-01-01). */
export const DRAFT_STEPS: HowToStep[] = ["move", "ai"];
/** The same draft once the feedback is there; only from the button. */
export const FOUND_STEPS: HowToStep[] = ["found", "move"];
const TITLES: Record<HowToStep, string> = {
  mic: "마이크를 누르고 말해 보세요",
  script: "말하는 만큼 대본이 따라와요",
  edit: "두 번 클릭해서 대본을 고쳐요",
  runs: "연습 기록에서 고칠 곳을 확인해요",
  move: "화살표로 문장을 옮겨요",
  ai: "AI에게 대본 피드백을 받아요",
  found: "상황과 청중에 맞춘 피드백이에요",
};
const PAD: Record<HowToStep, number> = { mic: 8, script: 12, edit: 12, runs: 0, move: 12, ai: 6, found: 12 };

const EDGE = 16; // between the bubble and the window's edge, and between it and what it points at
type Box = { left: number; top: number; width: number; height: number };

interface Props {
  steps: HowToStep[];
  /** What a step points at, once it is on the screen. */
  find: (step: HowToStep) => Element | null | undefined;
  /** The screen turns to what the step is about. */
  onStep: (step: HowToStep) => void;
  onClose: () => void;
}

/** 사용 방법 (SEEUN, 2026-12-31): coach marks on the real screen. Shown once by themselves, then from the top bar. */
export function HowTo({ steps, find, onStep, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [hole, setHole] = useState<Box | null>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const name = steps[step];
  const last = step === steps.length - 1;
  const ipad = unsupportedReason(navigator) === "ipad";

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => nextRef.current?.focus({ preventScroll: true }), [step]);

  const findRef = useRef(find);
  useLayoutEffect(() => {
    findRef.current = find;
  });
  // The page moves under it (window size, results being read in), so the place is looked up every frame.
  useLayoutEffect(() => {
    let frame = 0;
    let before = "";
    const place = () => {
      frame = requestAnimationFrame(place);
      const target = findRef.current(name)?.getBoundingClientRect();
      const bubble = bubbleRef.current;
      if (!target?.width || !bubble) return;
      const pad = PAD[name];
      const left = Math.max(4, target.left - pad);
      const top = Math.max(4, target.top - pad);
      const box = {
        left,
        top,
        width: Math.min(innerWidth - 4, target.right + pad) - left,
        height: Math.min(innerHeight - 4, target.bottom + pad) - top,
      };
      const w = bubble.offsetWidth;
      const h = bubble.offsetHeight;
      const within = (at: number, size: number, room: number) => Math.max(EDGE, Math.min(at, room - size - EDGE));
      const beside = box.left - w - EDGE;
      const at =
        beside >= EDGE
          ? { left: beside, top: within(box.top + box.height / 2 - h / 2, h, innerHeight) }
          : { left: within(box.left + box.width / 2 - w / 2, w, innerWidth), top: within(box.top - h - EDGE, h, innerHeight) };
      const now = JSON.stringify([box, at]);
      if (now === before) return;
      before = now;
      setHole(box);
      setSpot(at);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [name]);

  const go = (to: number) => {
    if (to >= steps.length) return onClose();
    setStep(to);
    onStep(steps[to]);
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.layer}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Keys pressed here must not also move slides.
      onKeyDown={(e) => e.stopPropagation()}
    >
      {/* The lit place takes a press too: it is what one is told to press. */}
      <div
        className={`${styles.hole} ${name === "mic" ? styles.round : ""}`}
        style={hole ?? { left: 0, top: 0, width: 0, height: 0 }}
        onClick={() => go(step + 1)}
        aria-hidden="true"
      />
      <div ref={bubbleRef} className={styles.bubble} style={spot ?? { visibility: "hidden" }}>
        <button type="button" className={styles.close} onClick={onClose} aria-label="사용 방법 닫기">
          <CloseIcon width={18} height={18} />
        </button>
        <div aria-live="polite">
          <h2 id={titleId} className={styles.title}>
            {name === "edit" && ipad ? "두 번 눌러서 대본을 고쳐요" : TITLES[name]}
          </h2>
          {name === "mic" && <p className={styles.text}>대본을 소리 내어 읽으면 전체 시간과 슬라이드마다 걸린 시간을 재요.</p>}
          {name === "script" && (
            <>
              <Following />
              <p className={styles.text}>
                {ipad
                  ? "컴퓨터에서 쓸 수 있어요. 아이패드에서는 슬라이드를 직접 넘기며 연습해요."
                  : "지금 읽는 곳을 선과 별이 보여 줘요. 마지막 문장까지 말하면 다음 슬라이드로 넘어가요."}
              </p>
            </>
          )}
          {name === "edit" && (
            <>
              <Editing />
              <p className={styles.text}>고친 내용은 바로 저장돼요. 글자를 선택하면 굵게, 기울임, 밑줄도 넣을 수 있어요.</p>
            </>
          )}
          {name === "move" && (
            <>
              <Moving />
              <p className={styles.text}>
                {ipad ? "문장을 누르면" : "문장에 마우스를 올리면"} 화살표가 나와요. 잘못 나뉜 문장을 이전이나 다음 슬라이드로 옮길 수 있어요.
              </p>
            </>
          )}
          {name === "ai" && (
            <>
              <Advising />
              <p className={styles.text}>발표 정보에 넣은 상황과 청중, 심사 기준에 맞춰 고칠 곳을 알려 줘요. 완료를 누르기 전에 받을 수 있어요.</p>
            </>
          )}
          {name === "found" && (
            <>
              <Advising />
              <p className={styles.text}>같은 문장도 누가 듣는지에 따라 의견이 달라요. 색칠된 문장 옆의 의견을 보고 대본에 반영해 보세요.</p>
            </>
          )}
          {name === "runs" && (
            <ul className={styles.list}>
              <li>말 빠르기와 슬라이드마다 걸린 시간</li>
              <li>빠뜨린 문장과 말이 꼬인 문장</li>
              <li>대본과 다르게 말한 문장</li>
            </ul>
          )}
        </div>
        <div className={styles.foot}>
          <span className={styles.count} aria-label={`${steps.length}단계 중 ${step + 1}단계`}>
            {step + 1} / {steps.length}
          </span>
          {step > 0 && (
            <Button variant="soft" onClick={() => go(step - 1)}>
              이전
            </Button>
          )}
          <Button ref={nextRef} variant="accept" onClick={() => go(step + 1)}>
            {last ? "확인" : "다음"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

const FOLLOWED = ["안녕하세요, 발표를 시작할게요.", "먼저 문제부터 볼게요."];
/** Where each word ends, as the recognizer would tell it. */
const HEARD = FOLLOWED.flatMap((phrase, at) =>
  [...phrase.matchAll(/\S+/g)].map((word, i, words) => ({
    at,
    end: word.index + word[0].length - 1,
    last: i === words.length - 1,
  })),
);

/** The script being followed, drawn by the app's own TrackedScript, so it always looks as it does in a rehearsal. */
function Following() {
  const [n, setN] = useState(1);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ms = n < 0 ? 900 : n === HEARD.length - 1 ? 2000 : HEARD[n].last ? 900 : 600;
    const timer = window.setTimeout(() => setN(n === HEARD.length - 1 ? -1 : n + 1), ms);
    return () => window.clearTimeout(timer);
  }, [n]);
  return (
    <div className={styles.followed} aria-hidden="true" inert>
      <TrackedScript text={FOLLOWED.join("\n")} current={HEARD[n]?.at ?? 0} charIndex={HEARD[n]?.end ?? -1} drawn />
    </div>
  );
}

/** A sentence going over to the next slide and back. */
function Moving() {
  return (
    <div className={styles.moving} aria-hidden="true">
      {[1, 2].map((n) => (
        <div key={n} className={styles.slide}>
          <span>{n}</span>
          <i />
        </div>
      ))}
      <b className={styles.moved}>
        <ArrowUpIcon width={14} height={14} />
        <ArrowDownIcon width={14} height={14} />
        <i />
      </b>
    </div>
  );
}

/** What is shown, and for how long: two clicks, typing, choosing the word, 굵게. */
const EDITING = [
  { ms: 900 },
  { ms: 700, pointer: true },
  { ms: 600, pointer: true, clicks: true },
  { ms: 600, open: true },
  { ms: 260, open: true, typed: "바" },
  { ms: 800, open: true, typed: "바로" },
  { ms: 1000, open: true, typed: "바로", chosen: true },
  { ms: 1500, open: true, typed: "바로", chosen: true, bold: true },
  { ms: 1500, typed: "바로", bold: true },
];

/** A script line being edited, over and over (with reduced motion: the moment 굵게 is pressed). */
function Editing() {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const still = setTimeout(() => setAt(7));
      return () => clearTimeout(still);
    }
    const timer = setTimeout(() => setAt((at + 1) % EDITING.length), EDITING[at].ms);
    return () => clearTimeout(timer);
  }, [at]);
  const { pointer, clicks, open, typed, chosen, bold } = EDITING[at];
  return (
    <div className={styles.editing} aria-hidden="true">
      {chosen && (
        <span className={`${toolbar.toolbar} ${styles.tools}`}>
          {STYLE_BUTTONS.map(({ style, Icon }) => (
            <span key={style} data-on={bold && style === "bold"}>
              <Icon width={16} height={16} />
            </span>
          ))}
        </span>
      )}
      <span className={styles.field} data-open={open}>
        대본을{" "}
        {typed && <span className={chosen ? styles.chosen : undefined}>{bold ? <b>{typed}</b> : typed}</span>}
        {open && !chosen && <span className={styles.caret} />}
        {typed && " "}
        고칠 수 있어요.
        <svg className={styles.pointer} data-here={pointer} data-clicks={clicks} viewBox="0 0 20 20" width={20} height={20}>
          <circle cx="4" cy="3" r="10" />
          <path d="M4 3l4.2 12.4 2-5.2 5.2-2z" />
        </svg>
      </span>
    </div>
  );
}

/** The same sentence gets other advice before other listeners. */
const ADVISING = [
  { chosen: ["투자", "투자자"], advice: "몇 명이 겪는지 숫자로 보여 주세요." },
  { chosen: ["수업", "교수"], advice: "어떤 조사에서 나온 말인지 밝혀 주세요." },
];

/** A sentence the AI noted and what it says about it, for one talk and then for another. */
function Advising() {
  const [at, setAt] = useState(0);
  const { chosen, advice } = ADVISING[at];
  return (
    <div className={styles.advising} aria-hidden="true">
      <span key={at} className={styles.chips}>
        {chosen.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </span>
      <span>
        <span className={styles.noted}>많은 사람이 이 문제를 겪습니다.</span>
      </span>
      <span className={styles.advice} onAnimationIteration={() => setAt((n) => (n + 1) % ADVISING.length)}>
        {advice}
      </span>
    </div>
  );
}

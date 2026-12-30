"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { unsupportedReason } from "@/lib/speech";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/Icons";
import styles from "./HowTo.module.css";

export type HowToStep = "mic" | "script" | "runs";
const STEPS: HowToStep[] = ["mic", "script", "runs"];
const TITLES: Record<HowToStep, string> = {
  mic: "마이크를 누르고 말해 보세요",
  script: "말하는 만큼 대본이 따라와요",
  runs: "연습 기록에서 고칠 곳을 확인해요",
};

const EDGE = 16; // between the bubble and the window's edge, and between it and what it points at
type Box = { left: number; top: number; width: number; height: number };

interface Props {
  /** What a step points at, once it is on the screen. */
  find: (step: HowToStep) => Element | null | undefined;
  /** The screen turns to what the step is about. */
  onStep: (step: HowToStep) => void;
  onClose: () => void;
}

/** 사용 방법 (SEEUN, 2026-12-31): three coach marks on the real screen. Shown once by itself, then from the top bar. */
export function HowTo({ find, onStep, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [hole, setHole] = useState<Box | null>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const name = STEPS[step];
  const last = step === STEPS.length - 1;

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
      const pad = { mic: 8, script: 12, runs: 0 }[name];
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
    if (to >= STEPS.length) return onClose();
    setStep(to);
    onStep(STEPS[to]);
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
            {TITLES[name]}
          </h2>
          {name === "mic" && <p className={styles.text}>대본을 소리 내어 읽으면 전체 시간과 슬라이드마다 걸린 시간을 재요.</p>}
          {name === "script" && (
            <>
              <Following />
              <p className={styles.text}>
                {unsupportedReason(navigator) === "ipad"
                  ? "컴퓨터에서 쓸 수 있어요. 아이패드에서는 슬라이드를 직접 넘기며 연습해요."
                  : "지금 읽는 곳을 선과 별이 보여 줘요. 마지막 문장까지 말하면 다음 슬라이드로 넘어가요."}
              </p>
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
          <span className={styles.count} aria-label={`${STEPS.length}단계 중 ${step + 1}단계`}>
            {step + 1} / {STEPS.length}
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

/** The followed line in small, moving by itself (a still picture with reduced motion). */
function Following() {
  const words = "안녕하세요, 발표를 시작할게요.";
  return (
    <div className={styles.demo} aria-hidden="true">
      <span className={styles.phrase}>
        {words}
        <span className={styles.said}>{words}</span>
        <span className={styles.line} />
        <svg className={styles.star} viewBox="-18 -18 36 36" width={16} height={16}>
          <path d={SYMBOL_PATH} fill="currentColor" />
        </svg>
      </span>
    </div>
  );
}

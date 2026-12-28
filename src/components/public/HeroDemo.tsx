"use client";

import { useEffect, useState } from "react";
import { TrackedScript } from "@/components/editor/TrackedScript";
import styles from "./Public.module.css";

/*
 * The hero scene: only the script being followed, drawn by the app's own
 * TrackedScript so the page always shows what the app does.
 * Speech is simulated a word at a time.
 */
const PHRASES = [
  "안녕하세요, 이력서 작성 서비스 스크리비의 김민지입니다.",
  "국내 취업 준비생은 약 40만 명이고, 그중 해외 지원을 준비하는 학생은 해마다 늘고 있습니다.",
  "하지만 한국식 자기소개서와 해외 이력서는 쓰는 방식이 완전히 다릅니다.",
  "저희는 경험을 몇 줄 메모하는 것만으로 지원할 직무에 맞는 이력서를 만들어 드립니다.",
  "지금부터 어떻게 작동하는지 보여드리겠습니다.",
];
const SCRIPT = PHRASES.join("\n");

const WORD_MS = 430;
const PHRASE_GAP_MS = 650;
const LOOP_HOLD_MS = 2600;

/** Index of each word's last character. */
const wordEnds = (p: string) => [...p.matchAll(/\S+/g)].map((m) => (m.index ?? 0) + m[0].length - 1);
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// Still frame (reduced motion) and starting point: partway through the 2nd sentence.
const STILL = { phrase: 1, word: 4 };

export function HeroDemo() {
  const [at, setAt] = useState(STILL);
  const [elapsed, setElapsed] = useState(0);

  // Simulated recognition: one word at a time, a breath between sentences, then loop.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let { phrase, word } = STILL;
    let timer: number;
    const step = () => {
      let wait = WORD_MS;
      if (word < wordEnds(PHRASES[phrase]).length - 1) {
        word += 1;
        if (word === wordEnds(PHRASES[phrase]).length - 1) wait = phrase === PHRASES.length - 1 ? LOOP_HOLD_MS : PHRASE_GAP_MS;
      } else {
        phrase = (phrase + 1) % PHRASES.length;
        word = -1;
      }
      setAt({ phrase, word });
      timer = window.setTimeout(step, wait);
    };
    timer = window.setTimeout(step, 700);
    const tick = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(tick);
    };
  }, []);

  return (
    <div className={styles.demo} role="img" aria-label="연습 화면 예시: 말하는 대로 대본에 표시가 따라가요">
      <div className={styles.demoBar} aria-hidden="true">
        <span className={styles.demoDot} />
        <span>연습 중</span>
        <strong>{clock(158 + elapsed)}</strong>
        <span className={styles.demoSep} />
        <span>슬라이드</span>
        <strong>{clock(31 + elapsed)}</strong>
      </div>
      {/* inert: a picture of the app, so its phrases can't be clicked or focused */}
      <div className={styles.demoScript} inert>
        <TrackedScript text={SCRIPT} current={at.phrase} charIndex={wordEnds(PHRASES[at.phrase])[at.word] ?? -1} drawn />
      </div>
    </div>
  );
}

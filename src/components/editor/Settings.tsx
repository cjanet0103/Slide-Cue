"use client";

import { type ComponentType, type ReactNode, type SVGProps } from "react";
import {
  useLangPref,
  useSwitchPref,
  useThemePref,
  useViewPref,
  writeLang,
  writeSwitch,
  writeTheme,
  writeView,
  type LangPref,
  type SwitchPref,
} from "@/lib/prefs";
import { ChevronLeftIcon, DeviceIcon, MoonIcon, SunIcon } from "@/components/ui/Icons";
import { VIEWS } from "./Library";
import start from "./StartRehearsalButton.module.css";
import styles from "./Settings.module.css";

const LANGS: { value: LangPref; label: string; text: string }[] = [
  { value: "auto", label: "대본에 맞춤", text: "대본에 쓴 언어로 말소리를 알아들어요" },
  { value: "ko", label: "한국어", text: "언제나 한국어로 말소리를 알아들어요" },
  { value: "en", label: "English", text: "언제나 영어로 말소리를 알아들어요" },
];

const THEMES = [
  { value: "light", label: "밝은 화면", text: "언제나 밝은 화면으로 봐요", Icon: SunIcon },
  { value: "dark", label: "어두운 화면", text: "언제나 어두운 화면으로 봐요", Icon: MoonIcon },
  { value: "system", label: "기기에 맞춤", text: "컴퓨터나 아이패드의 화면 설정을 따라가요", Icon: DeviceIcon },
] as const;

const VIEW_TEXT = {
  normal: "보통 격자로 여러 발표를 한눈에 봐요",
  large: "큰 격자로 첫 슬라이드를 크게 봐요",
  list: "목록으로 이름을 길게 봐요",
};

/** 설정, a page of its own (SEEUN: not a pop-up). Changes are kept at once, so there is no save button. */
export function Settings({ onBack }: { onBack: () => void }) {
  const view = useViewPref();
  const theme = useThemePref();
  const tracking = useSwitchPref("tracking");
  const lang = useLangPref();
  const fullscreen = useSwitchPref("fullscreen");

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="뒤로" title="뒤로">
          <ChevronLeftIcon />
        </button>
        <h1 className={styles.title}>설정</h1>
      </header>

      <section className={styles.card}>
        <Row title="내 발표 보기 방식" text={VIEW_TEXT[view]}>
          <IconChoice label="내 발표 보기 방식" options={VIEWS.map((v) => ({ value: v.view, ...v }))} value={view} onPick={writeView} />
        </Row>
      </section>

      <section className={styles.card}>
        <Row title="화면 테마" text={THEMES.find((t) => t.value === theme)!.text}>
          <IconChoice label="화면 테마" options={THEMES} value={theme} onPick={writeTheme} />
        </Row>
      </section>

      <section className={styles.card} aria-labelledby="settings-rehearsal">
        <h2 id="settings-rehearsal" className={styles.heading}>
          연습
        </h2>
        <Row title="연습 화면" text={fullscreen ? "슬라이드를 크게 보며 연습해요" : "슬라이드와 대본을 나란히 보며 연습해요"}>
          <div className={start.langs} role="radiogroup" aria-label="연습 화면">
            {[true, false].map((full) => (
              <button
                key={String(full)}
                type="button"
                role="radio"
                aria-checked={fullscreen === full}
                className={`${start.lang} ${fullscreen === full ? start.langActive : ""}`}
                onClick={() => writeSwitch("fullscreen", full)}
              >
                {full ? "전체 화면" : "기본 화면"}
              </button>
            ))}
          </div>
        </Row>
        <SwitchRow pref="tracking" title="대본 따라가기" text="말하는 위치를 대본에 표시해요" />
        <SwitchRow
          pref="autoAdvance"
          title="슬라이드 자동 넘김"
          text={tracking ? "장 끝까지 말하면 자동으로 넘겨요" : "대본 따라가기와 함께 사용해요"}
          disabled={!tracking}
        />
        <SwitchRow pref="audience" title="프로젝터에 슬라이드 띄우기" text="프로젝터를 연결했을 때만 사용해요" />
      </section>

      <section className={styles.card}>
        <Row title="발표 언어" text={LANGS.find((l) => l.value === lang)!.text}>
          <div className={start.langs} role="radiogroup" aria-label="발표 언어">
            {LANGS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={lang === value}
                className={`${start.lang} ${lang === value ? start.langActive : ""}`}
                onClick={() => writeLang(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </Row>
      </section>
    </div>
  );
}

export function Row({ title, text, muted = false, children }: { title: string; text: string; muted?: boolean; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.words}>
        <span className={`${styles.name} ${muted ? styles.muted : ""}`}>{title}</span>
        <span className={styles.text}>{text}</span>
      </div>
      {children}
    </div>
  );
}

function IconChoice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { value: T; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className={styles.views} role="radiogroup" aria-label={label}>
      {options.map(({ value: option, label: name, Icon }) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          aria-label={name}
          title={name}
          className={styles.view}
          onClick={() => onPick(option)}
        >
          <Icon width={20} height={20} />
        </button>
      ))}
    </div>
  );
}

function SwitchRow({ pref, title, text, disabled = false }: { pref: SwitchPref; title: string; text: string; disabled?: boolean }) {
  const on = useSwitchPref(pref) && !disabled;
  return (
    <Row title={title} text={text} muted={disabled}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        className={`${start.switch} ${on ? start.switchOn : ""}`}
        onClick={() => writeSwitch(pref, !on)}
        disabled={disabled}
      >
        <span className={start.knob} />
      </button>
    </Row>
  );
}

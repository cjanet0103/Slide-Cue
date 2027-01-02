"use client";

import { LoadingStar } from "@/components/brand/LoadingStar";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/matching";
import { checkOnDevice, installOnDevice, usesLocal, type OnDeviceSupport } from "@/lib/speech";
import { exactInstalled, exactSupported, installExact } from "@/lib/exactSpeech";
import { readSwitch, useLangPref, useSwitchPref, writeSwitch } from "@/lib/prefs";
import { prepareSemantic } from "@/lib/semantic";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { MicIcon, PlayFromHereIcon, PlayIcon } from "@/components/ui/Icons";
import { CopyAddressButton } from "./CopyAddressButton";
import styles from "./StartRehearsalButton.module.css";

export interface StartOptions {
  /** Live script tracking on, and confirmed to work here. */
  tracking: boolean;
  lang: Lang;
  /** Move to the next slide when its opening is said (only with tracking). */
  autoAdvance: boolean;
  /** Also write down exactly what is said, for the results. */
  exact: boolean;
  /** Show the slides on the projector (only offered when one is connected). Such talks aren't saved. */
  audience: boolean;
  /** The slide nearly fills the screen, the script stands below it. */
  fullscreen: boolean;
}

interface Props {
  /** Slide the presenter is looking at (0-based). */
  current: number;
  /** Language guessed from the script. */
  defaultLang: Lang;
  onStart: (fromSlide: number, options: StartOptions) => void;
  /** A second display (projector) is connected. */
  secondScreen?: boolean;
  /** Ask for screen-placement permission ahead of the start click. */
  onPrepareAudience?: () => void;
}

type Support = OnDeviceSupport | "checking" | "installing" | "install-failed";

const SUPPORT_TEXT: Record<Support, string> = {
  checking: "사용할 수 있는지 확인하는 중…",
  available: "", // nothing to say: the switch works
  "needs-install": "언어팩을 설치하면 사용할 수 있어요",
  installing: "언어팩 설치 중…",
  "install-failed": "언어팩을 설치하지 못했어요. 인터넷 연결과 저장 공간을 확인해 주세요",
  "other-browser": "Chrome 브라우저에서 사용할 수 있어요",
  "chrome-unsupported": "Chrome을 최신 버전으로 업데이트해 주세요",
  ipad: "아이패드는 아직 지원하지 않아요",
};

/** The screen in small: the slide, and the script with the line being said, beside or below it. */
function ViewPicture({ full }: { full: boolean }) {
  return (
    <svg className={styles.picture} viewBox="0 0 136 80" aria-hidden="true">
      {full ? (
        <>
          <rect className={styles.paper} x="36" y="9" width="64" height="36" rx="3" />
          <path className={styles.ink} d="M44 19h22M44 26h13" />
          <path className={styles.sheet} d="M0 80V60a8 8 0 0 1 8-8h120a8 8 0 0 1 8 8v20z" />
          <path className={styles.next} d="M63 57h10" />
          <path className={styles.said} d="M38 66h60" />
          <path className={styles.spoken} d="M38 73h34" />
        </>
      ) : (
        <>
          <rect className={styles.paper} x="12" y="21" width="66" height="38" rx="3" />
          <path className={styles.ink} d="M20 32h22M20 39h13" />
          <path className={styles.next} d="M90 24h26M90 56h30" />
          <path className={styles.said} d="M90 37h34" />
          <path className={styles.spoken} d="M90 44h20" />
        </>
      )}
    </svg>
  );
}

/**
 * 연습 시작: choose where to start, and whether to follow the script by voice.
 * The round mic button itself grows into the menu (SEEUN's "dropdown menu morph").
 * Speech is recognized on this device only (PRD §4.3); otherwise rehearsal runs manually.
 */
export function StartRehearsalButton({
  current,
  defaultLang,
  onStart,
  secondScreen = false,
  onPrepareAudience,
}: Props) {
  const [open, setOpen] = useState(false);
  const audiencePref = useSwitchPref("audience");
  const audienceOn = secondScreen && audiencePref;
  const trackingPref = useSwitchPref("tracking");
  const autoAdvancePref = useSwitchPref("autoAdvance");
  const fullscreenPref = useSwitchPref("fullscreen");
  /** Picked here: for this time only. Which one is chosen beforehand is set in 설정. */
  const [pickedView, setPickedView] = useState<boolean | null>(null);
  const fullscreen = pickedView ?? fullscreenPref;
  const langPref = useLangPref();
  /** Picked here: for this deck, until it is closed. */
  const [pickedLang, setPickedLang] = useState<Lang | null>(null);
  const lang = pickedLang ?? (langPref === "auto" ? defaultLang : langPref);
  const [support, setSupport] = useState<Support>("checking");
  const [asking, setAsking] = useState(false);
  /** The model for exact results (Korean only): there, still to be downloaded, or not for this language or browser. */
  const [exact, setExact] = useState<"ready" | "missing" | null>(null);
  const [justInstalled, setJustInstalled] = useState(false);
  const [installPct, setInstallPct] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const morphRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const trackingUsable = support === "available";
  const trackingOn = trackingPref && trackingUsable;

  // The size to grow to: its lines change with the language pack and the projector.
  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const observer = new ResizeObserver(() =>
      morphRef.current?.style.setProperty("--open-height", `${menu.offsetHeight}px`),
    );
    observer.observe(menu);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    // The button is gone while the menu is there, so the keyboard goes on in the menu.
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const check = (l: Lang) => {
    setSupport("checking");
    setExact(null);
    if (l === "ko" && exactSupported())
      exactInstalled().then(
        (there) => setExact(there ? "ready" : "missing"),
        () => {},
      );
    checkOnDevice(l).then((result) => {
      setSupport(result);
      // Fetch the meaning model ahead of time so it's ready when speaking starts.
      if (result === "available" && readSwitch("tracking")) prepareSemantic();
    });
  };

  const openMenu = () => {
    if (support !== "installing") check(lang);
    // Ask for screen permission now (a click), so the start click opens the window at once.
    if (audienceOn) onPrepareAudience?.();
    setJustInstalled(false);
    setPickedView(null);
    setOpen(true);
  };

  const chooseLang = (l: Lang) => {
    setPickedLang(l);
    setJustInstalled(false);
    check(l);
  };

  const toggleTracking = () => {
    const next = !trackingPref;
    writeSwitch("tracking", next);
    if (next && trackingUsable) prepareSemantic();
  };

  const toggleAutoAdvance = () => writeSwitch("autoAdvance", !autoAdvancePref);

  const toggleAudience = () => {
    const next = !audiencePref;
    writeSwitch("audience", next);
    if (next) onPrepareAudience?.();
  };

  const install = async () => {
    setAsking(false);
    setSupport("installing");
    setInstallPct(0);
    // Following the script comes first; if only the exact results fail, they are offered again.
    const needed = support !== "available";
    const first = !needed ? 0 : usesLocal(lang) ? 75 : 1;
    const ok = !needed || (await installOnDevice(lang, (pct) => setInstallPct(Math.floor((pct * first) / 100))));
    if (ok && exact === "missing")
      await installExact((pct) => setInstallPct(first + Math.floor((pct * (100 - first)) / 100))).catch(() => {});
    setJustInstalled(ok);
    if (ok) check(lang);
    else setSupport("install-failed");
  };

  const start = (from: number) => {
    setOpen(false);
    onStart(from, {
      tracking: trackingOn,
      lang,
      autoAdvance: trackingOn && autoAdvancePref,
      exact: exact === "ready" && lang === "ko",
      audience: audienceOn,
      fullscreen,
    });
  };

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <div
        ref={morphRef}
        className={styles.morph}
        data-open={open}
      >
        <div ref={menuRef} className={styles.menu} role="menu" aria-label="연습 시작 설정" inert={!open}>
          {/* How the screen will look, as two small pictures; 설정 says which is chosen beforehand. */}
          <div className={styles.views} role="radiogroup" aria-label="연습 화면">
            {(
              [
                [false, "기본 화면"],
                [true, "전체 화면"],
              ] as const
            ).map(([full, label]) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={fullscreen === full}
                className={styles.view}
                onClick={() => setPickedView(full)}
              >
                <ViewPicture full={full} />
                {label}
              </button>
            ))}
          </div>

          {/* What the menu is for: two buttons, one above the other. Everything below only sets how. */}
          <div className={styles.starts}>
            <button type="button" role="menuitem" className={`${styles.start} ${styles.startMain}`} onClick={() => start(0)}>
              <span className={styles.startIcon}>
                <PlayIcon width={20} height={20} />
              </span>
              <span>첫 슬라이드부터 연습하기</span>
            </button>
            {current > 0 && (
              <button type="button" role="menuitem" className={styles.start} onClick={() => start(current)}>
                <span className={styles.startIcon}>
                  <PlayFromHereIcon width={20} height={20} />
                </span>
                <span>현재 슬라이드부터 연습하기</span>
              </button>
            )}
          </div>

          {/* One line each: name left, control right. A second line only when something is missing. */}
          <div className={styles.settings}>
            <div className={styles.trackRow}>
              <div className={styles.trackText}>
                <span className={styles.itemTitle}>대본 따라가기</span>
                <span className={styles.itemSub} aria-live="polite">
                  {justInstalled && trackingUsable && "설치를 마쳤어요"}
                  {(support === "checking" || support === "installing") && <LoadingStar size={14} className={styles.waitStar} />}
                  {SUPPORT_TEXT[support] || (exact === "missing" && "언어팩을 추가하면 연습 결과가 더 정확해져요")}
                  {support === "installing" && installPct > 0 && ` ${installPct}%`}
                </span>
                {support === "other-browser" && <CopyAddressButton className={styles.copy} />}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={trackingOn}
                aria-label="대본 따라가기"
                className={`${styles.switch} ${trackingOn ? styles.switchOn : ""}`}
                onClick={toggleTracking}
                disabled={!trackingUsable}
              >
                <span className={styles.knob} />
              </button>
            </div>

            {(support === "needs-install" || support === "install-failed" || (trackingUsable && exact === "missing")) && (
              <button type="button" className={styles.install} onClick={() => setAsking(true)}>
                {support === "install-failed" ? "언어팩 다시 설치하기" : trackingUsable ? "언어팩 추가하기" : "언어팩 설치하기"}
              </button>
            )}

            <div className={`${styles.trackRow} ${trackingOn ? "" : styles.rowDisabled}`}>
              <span className={styles.itemTitle}>슬라이드 자동 넘김</span>
              <button
                type="button"
                role="switch"
                aria-checked={trackingOn && autoAdvancePref}
                aria-label="슬라이드 자동 넘김"
                className={`${styles.switch} ${trackingOn && autoAdvancePref ? styles.switchOn : ""}`}
                onClick={toggleAutoAdvance}
                disabled={!trackingOn}
              >
                <span className={styles.knob} />
              </button>
            </div>

            <div className={styles.trackRow}>
              <span className={styles.itemTitle}>발표 언어</span>
              <div className={styles.langs} role="radiogroup" aria-label="발표 언어">
                {(
                  [
                    ["ko", "한국어"],
                    ["en", "English"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={lang === value}
                    className={`${styles.lang} ${lang === value ? styles.langActive : ""}`}
                    onClick={() => chooseLang(value)}
                    disabled={support === "installing"}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Only with a projector connected: slides there, script here (PowerPoint-style presenter view) */}
            {secondScreen && (
              <div className={styles.trackRow}>
                <div className={styles.trackText}>
                  <span className={styles.itemTitle}>프로젝터에 슬라이드 띄우기</span>
                  <span className={styles.itemSub}>기록은 남지 않아요</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audienceOn}
                  aria-label="프로젝터에 슬라이드 띄우기"
                  className={`${styles.switch} ${audienceOn ? styles.switchOn : ""}`}
                  onClick={toggleAudience}
                >
                  <span className={styles.knob} />
                </button>
              </div>
            )}
          </div>
        </div>
        <button
          ref={buttonRef}
          type="button"
          className={styles.fab}
          onClick={openMenu}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="연습 시작"
          title="연습 시작"
          aria-hidden={open}
          tabIndex={open ? -1 : 0}
        >
          <MicIcon width={22} height={22} />
        </button>
      </div>

      {asking && (
        <ConfirmDialog
          title={trackingUsable ? "언어팩을 추가하시겠어요?" : "언어팩을 설치하시겠어요?"}
          confirmLabel="동의하고 설치하기"
          onConfirm={install}
          onCancel={() => setAsking(false)}
        >
          {/* Sizes: Chrome's Korean pack + recognizer measured at ~90 MB, our model ~130 MB, the meaning model ~120 MB, exact results 40 MB */}
          <dl className={styles.facts}>
            <dt>용도</dt>
            <dd>{trackingUsable ? "말한 내용을 더 정확하게 받아 적어 연습 결과에 표시" : "발표 음성을 인식해 대본의 현재 위치와 연습 결과를 표시"}</dd>
            <dt>용량</dt>
            <dd>약 {trackingUsable ? 40 : (usesLocal(lang) ? 250 : 200) + (exact === "missing" ? 40 : 0)}MB, 처음 한 번만 설치</dd>
            <dt>개인정보</dt>
            <dd>음성은 기기에서만 처리, 외부 전송 없음</dd>
          </dl>
        </ConfirmDialog>
      )}
    </div>
  );
}

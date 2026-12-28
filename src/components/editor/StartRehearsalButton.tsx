"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/matching";
import { checkOnDevice, installOnDevice, usesLocal, type OnDeviceSupport } from "@/lib/speech";
import { prepareSemantic } from "@/lib/semantic";
import { Button } from "@/components/ui/Button";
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
  /** Show the slides on the projector (only offered when one is connected). Such talks aren't saved. */
  audience: boolean;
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
  /** "fab": the round mic button in the bottom-right corner; its menu opens upward. */
  variant?: "pill" | "fab";
}

const AUDIENCE_KEY = "slidecue.audienceScreen";
// With a projector connected, showing the slides there is on unless turned off.
function readAudiencePref(): boolean {
  try {
    return localStorage.getItem(AUDIENCE_KEY) !== "0";
  } catch {
    return true;
  }
}

const TRACKING_KEY = "slidecue.tracking";
const AUTO_ADVANCE_KEY = "slidecue.autoAdvance";
// PRD: auto-advance is on until the presenter turns it off.
function readAutoAdvancePref(): boolean {
  try {
    return localStorage.getItem(AUTO_ADVANCE_KEY) !== "0";
  } catch {
    return false;
  }
}
function readTrackingPref(): boolean {
  try {
    return localStorage.getItem(TRACKING_KEY) !== "0";
  } catch {
    return true;
  }
}

type Support = OnDeviceSupport | "checking" | "installing" | "install-failed";

const SUPPORT_TEXT: Record<Support, string> = {
  checking: "사용할 수 있는지 확인하는 중…",
  available: "말하는 위치를 대본에 표시해요",
  "needs-install": "언어팩을 설치하면 사용할 수 있어요",
  installing: "언어팩 설치 중…",
  "install-failed": "언어팩을 설치하지 못했어요. 인터넷 연결과 저장 공간을 확인해 주세요",
  "other-browser": "Chrome 브라우저에서 사용할 수 있어요",
  "chrome-unsupported": "Chrome을 최신 버전으로 업데이트해 주세요",
  ipad: "아이패드는 아직 지원하지 않아요",
};

/**
 * 연습 시작: choose where to start, and whether to follow the script by voice.
 * Speech is recognized on this device only (PRD §4.3); otherwise rehearsal runs manually.
 */
export function StartRehearsalButton({
  current,
  defaultLang,
  onStart,
  secondScreen = false,
  onPrepareAudience,
  variant = "pill",
}: Props) {
  const [open, setOpen] = useState(false);
  const [audiencePref, setAudiencePref] = useState(readAudiencePref);
  const audienceOn = secondScreen && audiencePref;
  const [trackingPref, setTrackingPref] = useState(readTrackingPref);
  const [autoAdvancePref, setAutoAdvancePref] = useState(readAutoAdvancePref);
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [support, setSupport] = useState<Support>("checking");
  const [asking, setAsking] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [installPct, setInstallPct] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackingUsable = support === "available";
  const trackingOn = trackingPref && trackingUsable;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const check = (l: Lang) => {
    setSupport("checking");
    checkOnDevice(l).then((result) => {
      setSupport(result);
      // Fetch the meaning model ahead of time so it's ready when speaking starts.
      if (result === "available" && readTrackingPref()) prepareSemantic();
    });
  };

  const toggleMenu = () => {
    if (!open && support !== "installing") check(lang);
    // Ask for screen permission now (a click), so the start click opens the window at once.
    if (!open && audienceOn) onPrepareAudience?.();
    setJustInstalled(false);
    setOpen(!open);
  };

  const chooseLang = (l: Lang) => {
    setLang(l);
    setJustInstalled(false);
    check(l);
  };

  const toggleTracking = () => {
    const next = !trackingPref;
    setTrackingPref(next);
    if (next && trackingUsable) prepareSemantic();
    try {
      localStorage.setItem(TRACKING_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  };

  const toggleAutoAdvance = () => {
    const next = !autoAdvancePref;
    setAutoAdvancePref(next);
    try {
      localStorage.setItem(AUTO_ADVANCE_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  };

  const toggleAudience = () => {
    const next = !audiencePref;
    setAudiencePref(next);
    if (next) onPrepareAudience?.();
    try {
      localStorage.setItem(AUDIENCE_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  };

  const install = async () => {
    setAsking(false);
    setSupport("installing");
    setInstallPct(0);
    const ok = await installOnDevice(lang, setInstallPct);
    setJustInstalled(ok);
    if (ok) check(lang);
    else setSupport("install-failed");
  };

  const start = (from: number) => {
    setOpen(false);
    onStart(from, { tracking: trackingOn, lang, autoAdvance: trackingOn && autoAdvancePref, audience: audienceOn });
  };

  return (
    <div ref={wrapRef} className={styles.wrap}>
      {variant === "fab" ? (
        <button
          type="button"
          className={styles.fab}
          onClick={toggleMenu}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="연습 시작"
          title="연습 시작"
        >
          <MicIcon width={22} height={22} />
        </button>
      ) : (
        <Button variant="primary" onClick={toggleMenu} aria-haspopup="menu" aria-expanded={open}>
          <MicIcon width={18} height={18} />
          연습 시작
        </Button>
      )}

      {open && (
        <div className={`${styles.menu} ${variant === "fab" ? styles.menuUp : ""}`} role="menu" aria-label="연습 시작 설정">
          {/* What the menu is for: two buttons side by side, as in PowerPoint. Everything below only sets how. */}
          <div className={styles.starts}>
            <button type="button" role="menuitem" className={`${styles.start} ${styles.startMain}`} onClick={() => start(0)}>
              <PlayIcon width={20} height={20} />
              <span>첫 슬라이드부터 연습하기</span>
            </button>
            {current > 0 && (
              <button type="button" role="menuitem" className={styles.start} onClick={() => start(current)}>
                <PlayFromHereIcon width={20} height={20} />
                <span>현재 슬라이드부터 연습하기</span>
              </button>
            )}
          </div>

          <p className={styles.settingsTitle}>연습 설정</p>

          <div className={styles.trackRow}>
            <div className={styles.trackText}>
              <span className={styles.itemTitle}>대본 따라가기</span>
              <span className={styles.itemSub} aria-live="polite">
                {justInstalled && trackingUsable && "설치를 마쳤어요. "}
                {SUPPORT_TEXT[support]}
                {support === "installing" && installPct > 0 && ` ${installPct}%`}
              </span>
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

          <div className={styles.trackOptions}>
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
            {support === "other-browser" && <CopyAddressButton className={styles.copy} />}
          </div>

          {(support === "needs-install" || support === "install-failed") && (
            <button type="button" className={styles.install} onClick={() => setAsking(true)}>
              {support === "install-failed" ? "언어팩 다시 설치하기" : "언어팩 설치하기"}
            </button>
          )}

          <div className={`${styles.trackRow} ${trackingOn ? "" : styles.rowDisabled}`}>
            <div className={styles.trackText}>
              <span className={styles.itemTitle}>슬라이드 자동 넘김</span>
              <span className={styles.itemSub}>
                {trackingOn ? "장 끝까지 말하면 자동으로 넘겨요" : "대본 따라가기와 함께 사용해요"}
              </span>
            </div>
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

          {/* Only with a projector connected: slides there, script here (PowerPoint-style presenter view) */}
          {secondScreen && (
            <div className={styles.trackRow}>
              <div className={styles.trackText}>
                <span className={styles.itemTitle}>프로젝터에 슬라이드 띄우기</span>
                <span className={styles.itemSub}>대본은 이 화면에만 보이고, 기록은 남지 않아요</span>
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
      )}

      {asking && (
        <ConfirmDialog
          title="언어팩을 설치하시겠어요?"
          confirmLabel="동의하고 설치하기"
          onConfirm={install}
          onCancel={() => setAsking(false)}
        >
          {/* Sizes: Chrome's Korean pack + recognizer measured at ~90 MB, our model ~130 MB, the meaning model ~120 MB */}
          <dl className={styles.facts}>
            <dt>용도</dt>
            <dd>발표 음성을 인식해 대본의 현재 위치를 표시</dd>
            <dt>용량</dt>
            <dd>약 {usesLocal(lang) ? 250 : 200}MB, 처음 한 번만 설치</dd>
            <dt>개인정보</dt>
            <dd>음성은 기기에서만 처리, 외부 전송 없음</dd>
          </dl>
        </ConfirmDialog>
      )}
    </div>
  );
}

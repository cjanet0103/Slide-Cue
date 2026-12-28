"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/matching";
import { checkOnDevice, installOnDevice, serverCompany, usesLocal, type Engine, type OnDeviceSupport } from "@/lib/speech";
import { prepareSemantic } from "@/lib/semantic";
import { Button } from "@/components/ui/Button";
import { MicIcon } from "@/components/ui/Icons";
import styles from "./StartRehearsalButton.module.css";

export interface StartOptions {
  /** Live script tracking on, and confirmed to work here. */
  tracking: boolean;
  lang: Lang;
  /** Where speech is recognized; "server" only after the presenter agreed. */
  engine: Engine;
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
// PRD: auto-advance defaults to off (manual) until the presenter turns it on.
function readAutoAdvancePref(): boolean {
  try {
    return localStorage.getItem(AUTO_ADVANCE_KEY) === "1";
  } catch {
    return false;
  }
}
const ENGINE_KEY = "slidecue.speechEngine";
const CONSENT_KEY = "slidecue.speechServerAgreed";
const agreedToServer = () => {
  try {
    return localStorage.getItem(CONSENT_KEY) === "1";
  } catch {
    return false;
  }
};
// Speech stays on this device until the presenter picks the server and agrees.
function readEnginePref(): Engine {
  try {
    return localStorage.getItem(ENGINE_KEY) === "server" && agreedToServer() ? "server" : "device";
  } catch {
    return "device";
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
  checking: "이 기기에서 쓸 수 있는지 확인하는 중…",
  available: "말하는 구절을 대본에서 강조해요",
  "needs-install": "처음 한 번 음성 인식 파일을 받아야 해요",
  installing: "음성 인식 파일을 받는 중…",
  "install-failed": "받지 못했어요. 인터넷 연결과 저장 공간을 확인해 주세요",
  "other-browser": "컴퓨터용 Chrome에서 열면 쓸 수 있어요. 발표 자료는 새로 넣어야 해요",
  "chrome-unsupported": "Chrome을 최신 버전으로 업데이트해 주세요. 그래도 안 되면 직접 넘기며 진행해요",
  ipad: "아이패드에서는 아직 쓸 수 없어요. 직접 넘기며 진행해요",
};

/**
 * 연습 시작: choose where to start, and whether to follow the script by voice.
 * Speech is recognized on this device, or on the browser maker's server once the
 * presenter agreed (PRD §4.3); otherwise rehearsal runs manually.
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
  const [enginePref, setEnginePref] = useState(readEnginePref);
  const [asking, setAsking] = useState(false);
  const [installPct, setInstallPct] = useState(0);
  const [copyLabel, setCopyLabel] = useState("주소 복사");
  const wrapRef = useRef<HTMLDivElement>(null);
  // Only read once the menu is open, so the server-rendered page never asks for `navigator`.
  const company = open ? serverCompany(navigator) : null;
  const engine: Engine = company ? enginePref : "device";
  // The server needs nothing installed; `support` is about this device.
  const shown: Support = engine === "server" ? "available" : support;
  const trackingUsable = shown === "available";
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
      if ((result === "available" || readEnginePref() === "server") && readTrackingPref()) prepareSemantic();
    });
  };

  const toggleMenu = () => {
    if (!open && support !== "installing") check(lang);
    // Ask for screen permission now (a click), so the start click opens the window at once.
    if (!open && audienceOn) onPrepareAudience?.();
    setAsking(false);
    setOpen(!open);
  };

  const chooseEngine = (next: Engine, agreed = agreedToServer()) => {
    setAsking(next === "server" && !agreed);
    if (next === "server" && !agreed) return;
    setEnginePref(next);
    if (next === "server" && trackingPref) prepareSemantic();
    try {
      localStorage.setItem(ENGINE_KEY, next);
      if (next === "server") localStorage.setItem(CONSENT_KEY, "1");
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  };

  const chooseLang = (l: Lang) => {
    setLang(l);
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
    setSupport("installing");
    setInstallPct(0);
    const ok = await installOnDevice(lang, setInstallPct);
    if (ok) check(lang);
    else setSupport("install-failed");
  };

  // The project id means nothing in another browser, so copy the app's address only.
  const copyAddress = () =>
    navigator.clipboard.writeText(`${location.origin}/app`).then(
      () => setCopyLabel("복사했어요"),
      () => setCopyLabel("복사하지 못했어요"),
    );


  const start = (from: number) => {
    setOpen(false);
    onStart(from, { tracking: trackingOn, lang, engine, autoAdvance: trackingOn && autoAdvancePref, audience: audienceOn });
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
          <div className={styles.trackRow}>
            <div className={styles.trackText}>
              <span className={styles.itemTitle}>대본 따라가기</span>
              <span className={styles.itemSub}>{SUPPORT_TEXT[shown]}
                {shown === "installing" && installPct > 0 && ` ${installPct}%`}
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
            {(shown === "needs-install" || shown === "install-failed") && (
              <button type="button" className={styles.install} onClick={install}>
                {usesLocal(lang) ? "받기 (약 130MB)" : "언어팩 설치"}
              </button>
            )}
            {shown === "other-browser" && (
              <button type="button" className={styles.install} onClick={copyAddress}>
                {copyLabel}
              </button>
            )}
          </div>

          {company && (
            <div className={styles.engine}>
              <div className={styles.langs} role="radiogroup" aria-label="음성 인식 방식">
                {(
                  [
                    ["server", "정확한 인식"],
                    ["device", "기기 안에서만"],
                  ] as const
                ).map(([value, label]) => {
                  const on = (asking ? "server" : engine) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`${styles.lang} ${on ? styles.langActive : ""}`}
                      onClick={() => chooseEngine(value)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className={styles.engineText} aria-live="polite">
                {asking
                  ? `말소리를 ${company} 서버로 보내 글로 바꿔요. SlideCue는 말소리를 저장하지 않아요. 인터넷이 필요해요.`
                  : engine === "server"
                    ? `말소리를 ${company} 서버로 보내 글로 바꿔요`
                    : "말소리가 이 기기 밖으로 나가지 않아요"}
              </p>
              {asking && (
                <button type="button" className={styles.agree} onClick={() => chooseEngine("server", true)}>
                  동의하고 쓰기
                </button>
              )}
            </div>
          )}

          <div className={`${styles.trackRow} ${trackingOn ? "" : styles.rowDisabled}`}>
            <div className={styles.trackText}>
              <span className={styles.itemTitle}>슬라이드 자동 넘김</span>
              <span className={styles.itemSub}>
                {trackingOn ? "다음 장 설명을 시작하면 슬라이드를 넘겨요" : "대본 따라가기를 켜면 쓸 수 있어요"}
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
                <span className={styles.itemSub}>대본은 이 화면에만 보여요 · 기록은 남지 않아요</span>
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

          <div className={styles.divider} />

          <button type="button" role="menuitem" className={styles.item} onClick={() => start(0)}>
            <span className={styles.itemTitle}>처음부터</span>
          </button>
          {current > 0 && (
            <button type="button" role="menuitem" className={styles.item} onClick={() => start(current)}>
              <span className={styles.itemTitle}>현재 슬라이드부터</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * On-device speech recognition (PRD §4.3): the Web Speech API with
 * `processLocally = true` only. Korean in desktop browsers other than Chrome uses
 * our own model instead (src/lib/localSpeech.ts). If on-device processing can't be confirmed,
 * we fall back to manual mode — never to a cloud recognizer.
 */

import { installLocal, localInstalled, localSupported, prepareLocal, startLocal } from "./localSpeech";
import type { Lang } from "./matching";

/* Minimal typings: the DOM lib doesn't ship SpeechRecognition yet. */
interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecognitionResult };
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type Availability = "available" | "downloadable" | "downloading" | "unavailable";
interface RecognitionCtor {
  new (): Recognition;
  available?: (opts: { langs: string[]; processLocally: boolean }) => Promise<Availability>;
  install?: (opts: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

export const SPEECH_LANG: Record<Lang, string> = { ko: "ko-KR", en: "en-US" };

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Can this browser recognize `lang` on the device?
 * - "available": ready to use
 * - "needs-install": our model or the browser's language pack must be downloaded first
 * - otherwise no API, or on-device processing can't be confirmed: see `unsupportedReason`
 */
export type OnDeviceSupport = "available" | "needs-install" | UnsupportedReason;

/** What the presenter can do about it: open desktop Chrome, update Chrome, or (iPad) nothing yet. */
export type UnsupportedReason = "other-browser" | "chrome-unsupported" | "ipad";

interface BrowserInfo {
  userAgent: string;
  maxTouchPoints: number;
  userAgentData?: { brands: { brand: string }[] };
}

export function unsupportedReason(nav: BrowserInfo): UnsupportedReason {
  // iPad Safari calls itself a Mac; Macs have no touch screen. Chrome on iPad runs on Safari's engine.
  if (/iPad/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) return "ipad";
  // Edge, Whale, Brave etc. also say "Chrome" in the user agent; only the brand list tells them apart.
  if (nav.userAgentData?.brands.some((b) => b.brand === "Google Chrome")) return "chrome-unsupported";
  return "other-browser";
}

/**
 * Our model covers Korean on computers whose browser has no proven recognizer of its own.
 * Chrome keeps its own: with a real microphone ours was slower and less accurate there, and it
 * needs far more memory. The iPad comes later (its speed isn't measured yet).
 */
export const usesLocal = (lang: Lang) => lang === "ko" && unsupportedReason(navigator) === "other-browser" && localSupported();

export async function checkOnDevice(lang: Lang): Promise<OnDeviceSupport> {
  const unsupported = unsupportedReason(navigator);
  if (usesLocal(lang)) {
    try {
      if (!(await localInstalled())) return "needs-install";
      prepareLocal();
      return "available";
    } catch {
      return unsupported;
    }
  }
  const Ctor = getCtor();
  if (!Ctor || typeof Ctor.available !== "function") return unsupported;
  try {
    const result = await Ctor.available({ langs: [SPEECH_LANG[lang]], processLocally: true });
    if (result === "available") return "available";
    if (result === "downloadable" || result === "downloading") return "needs-install";
    return unsupported;
  } catch {
    return unsupported;
  }
}

/** Downloads the model or language pack. Must be called from a user click. `onProgress`: percent, our model only. */
export async function installOnDevice(lang: Lang, onProgress: (pct: number) => void): Promise<boolean> {
  if (usesLocal(lang)) {
    try {
      await installLocal(onProgress);
      return true;
    } catch {
      return false;
    }
  }
  const Ctor = getCtor();
  if (!Ctor || typeof Ctor.install !== "function") return false;
  try {
    return await Ctor.install({ langs: [SPEECH_LANG[lang]], processLocally: true });
  } catch {
    return false;
  }
}

/** Why live tracking stopped and the session fell back to manual. */
export type StopReason = "denied" | "error";

export interface RecognitionHandle {
  stop(): void;
}

interface StartOptions {
  lang: Lang;
  /** `finals`: all confirmed text this session (only grows). `interim`: current guess. */
  onResult: (finals: string, interim: string) => void;
  /** Recognition can't continue (permission denied or a hard error). */
  onStop: (reason: StopReason) => void;
}

const MAX_RESTARTS_PER_MINUTE = 20;

/**
 * Starts continuous on-device recognition. The browser's own recognizer ends a
 * session after silence; we restart it until `stop()` is called.
 * Call only after `checkOnDevice` returned "available".
 */
export function startRecognition({ lang, onResult, onStop }: StartOptions): RecognitionHandle | null {
  if (usesLocal(lang)) return startLocal(onResult, onStop);
  const Ctor = getCtor();
  if (!Ctor) return null;

  let stopped = false;
  let earlierFinals = "";
  let sessionFinals = "";
  let rec: Recognition | null = null;
  const restarts: number[] = [];

  const fail = (reason: StopReason) => {
    if (stopped) return;
    stopped = true;
    try {
      rec?.abort();
    } catch {
      // already stopped
    }
    onStop(reason);
  };

  const begin = () => {
    rec = new Ctor();
    rec.lang = SPEECH_LANG[lang];
    rec.continuous = true;
    rec.interimResults = true;
    rec.processLocally = true;

    rec.onresult = (e) => {
      let finals = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals += ` ${r[0].transcript}`;
        else interim += ` ${r[0].transcript}`;
      }
      sessionFinals = finals;
      onResult(`${earlierFinals}${sessionFinals}`, interim.trim());
    };

    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") fail("denied");
      else if (e.error !== "no-speech" && e.error !== "aborted") fail("error");
    };

    rec.onend = () => {
      if (stopped) return;
      earlierFinals += sessionFinals;
      sessionFinals = "";
      const now = Date.now();
      while (restarts.length && now - restarts[0] > 60_000) restarts.shift();
      if (restarts.length >= MAX_RESTARTS_PER_MINUTE) return fail("error");
      restarts.push(now);
      try {
        begin();
      } catch {
        fail("error");
      }
    };

    rec.start();
  };

  try {
    begin();
  } catch {
    return null;
  }

  return {
    stop() {
      stopped = true;
      try {
        rec?.stop();
      } catch {
        // already stopped
      }
    },
  };
}

/**
 * Speech recognition (PRD §4.3), on this device only: the Web Speech API with
 * `processLocally = true`, or for Korean in desktop browsers other than Chrome our own
 * model (src/lib/localSpeech.ts). Never a server; if it can't run, manual mode.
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
  onstart: (() => void) | null;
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
  /** Stop listening for a while (nothing is heard), then go on. Our own model has no pause yet. */
  setPaused?(paused: boolean): void;
}

interface StartOptions {
  lang: Lang;
  /** `finals`: all confirmed text this session (only grows). `interim`: current guess. */
  onResult: (finals: string, interim: string) => void;
  /** The microphone is allowed and on. May come again after a silence. */
  onReady: () => void;
  /** What our own recognizer hears (usesLocal), so the microphone is opened only once. Keep a copy: the sound is passed on. */
  onSound?: (samples: Float32Array<ArrayBuffer>, rate: number) => void;
  /** Recognition can't continue (permission denied or a hard error). */
  onStop: (reason: StopReason) => void;
}

/** Sessions in which nothing was heard; more than this means recognition is broken. */
const MAX_RESTARTS_PER_MINUTE = 20;

/** Listens until `stop()` is called. The browser ends a session after silence; we start the next one. */
export function startRecognition({ lang, onResult, onReady, onStop, onSound }: StartOptions): RecognitionHandle | null {
  if (usesLocal(lang)) return startLocal(onResult, onReady, onStop, onSound);
  const Ctor = getCtor();
  if (!Ctor) return null;

  let stopped = false;
  let paused = false;
  let running = false;
  let heard = false;
  let earlier = "";
  let sessionFinals = "";
  let sessionInterim = "";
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

    rec.onstart = () => {
      if (!stopped) onReady();
    };

    rec.onresult = (e) => {
      heard = true;
      let finals = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals += ` ${r[0].transcript}`;
        else interim += ` ${r[0].transcript}`;
      }
      sessionFinals = finals;
      sessionInterim = interim.trim();
      onResult(`${earlier}${sessionFinals}`, sessionInterim);
    };

    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") fail("denied");
      else if (e.error !== "no-speech" && e.error !== "aborted") fail("error");
    };

    rec.onend = () => {
      running = false;
      if (stopped) return;
      // A guess the browser never confirmed was still said. Dropping it would also make the
      // text shorter than the tracker's position in it, and the next words would be missed.
      earlier += sessionFinals + (sessionInterim && ` ${sessionInterim}`);
      sessionFinals = "";
      sessionInterim = "";
      if (paused) return;
      if (!heard) {
        const now = Date.now();
        while (restarts.length && now - restarts[0] > 60_000) restarts.shift();
        if (restarts.length >= MAX_RESTARTS_PER_MINUTE) return fail("error");
        restarts.push(now);
      }
      heard = false;
      try {
        begin();
      } catch {
        fail("error");
      }
    };

    rec.start();
    running = true;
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
    setPaused(next) {
      if (stopped || paused === next) return;
      paused = next;
      try {
        if (paused) rec?.stop();
        // still ending: its onend restarts it
        else if (!running) begin();
      } catch {
        fail("error");
      }
    },
  };
}

/**
 * Writes down exactly what is said in a Korean rehearsal, for 연습 결과, while the quick recognizer
 * follows the script: microphone → src/workers/exact.worker.ts → text per slide.
 * Sound is worked through piece by piece and dropped: no recording is kept, and none leaves this page.
 * Whatever goes wrong here, the rehearsal goes on and keeps the quick recognizer's text.
 */
import { useSyncExternalStore } from "react";
import { db } from "./db";
import { splitAtTurns, type TimedWord, type Turn } from "./exact";
import { download, downloaded, hearMicrophone, localSupported, openMicrophone } from "./localSpeech";
import { EXACT_CACHE, EXACT_FILES } from "./speechModel";

export const exactSupported = () => localSupported() && typeof DecompressionStream !== "undefined";
export const exactInstalled = () => downloaded(EXACT_CACHE, EXACT_FILES);
export const installExact = (onProgress: (pct: number) => void) => download(EXACT_CACHE, EXACT_FILES, onProgress);

type OutMsg =
  | { type: "progress"; session: number; at: number }
  | { type: "words"; session: number; words: TimedWord[] }
  | { type: "error" };

interface Listener {
  onProgress: (at: number) => void;
  onWords: (words: TimedWord[]) => void;
  onFail: () => void;
}

let worker: Worker | null = null;
let lastSession = 0;
const listeners = new Map<number, Listener>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("../workers/exact.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<OutMsg>) => {
      const msg = e.data;
      if (msg.type === "error") return drop();
      if (msg.type === "progress") listeners.get(msg.session)?.onProgress(msg.at);
      else listeners.get(msg.session)?.onWords(msg.words);
    };
    worker.onerror = drop;
  }
  return worker;
}

/** It broke: free it, so the next rehearsal loads a fresh one. */
function drop() {
  worker?.terminate();
  worker = null;
  listeners.forEach((l) => l.onFail());
  listeners.clear();
}

/** Runs whose exact text is still being worked out, and how much of what was left is done (0..1). */
const working = new Map<string, number>();
const watchers = new Set<() => void>();
function show(runId: string, share: number | null) {
  if (share === null) working.delete(runId);
  else working.set(runId, share);
  watchers.forEach((w) => w());
}
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** 0..1 while that run's exact text is being worked out, otherwise null. */
export const useExactProgress = (runId: string) =>
  useSyncExternalStore(
    watch,
    () => working.get(runId) ?? null,
    () => null,
  );

export interface ExactHandle {
  /** The microphone is allowed: start hearing. Resolves with the first sound, or when it can't be heard. */
  listen(): Promise<void>;
  /** Sound from a microphone opened elsewhere (`ownMic` false). The samples are given away. */
  hear(samples: Float32Array<ArrayBuffer>, rate: number): void;
  turnTo(slide: number): void;
  setPaused(paused: boolean): void;
  /** The rehearsal is over: work through the rest and add the text to the run, once `saved` is true. `quick`: the quick recognizer's text of each visit. */
  finish(runId: string, saved: Promise<boolean>, quick: string[]): void;
  cancel(): void;
}

/**
 * Call in the 연습 시작 click: browsers keep audio paused otherwise. `ownMic`: open the microphone here,
 * because the browser's own recognizer doesn't share what it hears.
 */
export function startExact(slide: number, ownMic: boolean): ExactHandle {
  const session = ++lastSession;
  const audio = ownMic ? new AudioContext() : null;
  let mic: MediaStream | null = null;
  let state: "waiting" | "listening" | "over" = "waiting";
  let paused = false;
  let broken = false;
  let sent = 0;
  let done = 0;
  const turns: Turn[] = [{ slide, at: 0 }];
  let heard = () => {};
  const hearing = new Promise<void>((done) => (heard = done));
  const fail = () => {
    broken = true;
    close();
  };
  const listener: Listener = { onProgress: (at) => (done = at), onWords: () => {}, onFail: fail };
  listeners.set(session, listener);

  const close = () => {
    state = "over";
    heard();
    mic?.getTracks().forEach((t) => t.stop());
    if (audio && audio.state !== "closed") audio.close().catch(() => {});
  };
  const cancel = () => {
    close();
    listeners.delete(session);
    worker?.postMessage({ type: "cancel", session });
  };

  const hear = (samples: Float32Array<ArrayBuffer>, rate: number) => {
    heard();
    if (state === "over" || paused) return;
    sent += samples.length / rate;
    getWorker().postMessage({ type: "audio", session, rate, samples }, [samples.buffer]);
  };

  const listen = () => {
    if (!audio || state !== "waiting") return hearing;
    state = "listening";
    const begin = async () => {
      mic = await openMicrophone();
      if (state === "over") return mic.getTracks().forEach((t) => t.stop());
      await hearMicrophone(audio, mic, (samples) => hear(samples, audio.sampleRate));
    };
    begin().catch(fail);
    return hearing;
  };
  // Opening the microphone takes up to 1.5 s: where it is allowed already, don't wait for the recognizer.
  if (audio)
    navigator.permissions?.query({ name: "microphone" as PermissionName }).then(
      (p) => p.state === "granted" && void listen(),
      () => {},
    );

  return {
    listen,
    hear,
    turnTo: (next) => void turns.push({ slide: next, at: sent }),
    setPaused: (p) => void (paused = p),
    finish(runId, saved, quick) {
      close();
      if (broken || sent === 0) return cancel();
      const from = done;
      show(runId, 0);
      const over = () => {
        listeners.delete(session);
        show(runId, null);
      };
      listener.onFail = over;
      listener.onProgress = (at) => show(runId, sent > from ? Math.min(1, (at - from) / (sent - from)) : 1);
      listener.onWords = async (words) => {
        try {
          const exact = splitAtTurns(words, turns, quick);
          if ((await saved) && exact.length > 0) await db.runs.update(runId, { exact });
        } catch {
          // The quick recognizer's text stays.
        }
        over();
      };
      getWorker().postMessage({ type: "finish", session });
    },
    cancel,
  };
}

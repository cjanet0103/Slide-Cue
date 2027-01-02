/**
 * Our own on-device Korean recognizer, the same in every desktop browser:
 * microphone → src/workers/recognizer.worker.ts → text.
 * Only the model files are downloaded (once); audio never leaves this page and isn't kept.
 */
import type { RecognitionHandle, StopReason } from "./speech";
import { MODEL_CACHE, MODEL_FILES } from "./speechModel";

export function localSupported(): boolean {
  return typeof WebAssembly !== "undefined" && typeof AudioWorkletNode !== "undefined" && typeof caches !== "undefined";
}

interface ModelFile {
  url: string;
  bytes: number;
}

export async function downloaded(cacheName: string, files: ModelFile[]): Promise<boolean> {
  const cache = await caches.open(cacheName);
  return (await Promise.all(files.map((f) => cache.match(f.url)))).every(Boolean);
}
export const localInstalled = () => downloaded(MODEL_CACHE, MODEL_FILES);

let installing: Promise<void> | null = null;
let report: (pct: number) => void = () => {};

/** Downloads the model files that aren't cached yet. Rejects if one can't be fetched or stored in full. */
export function installLocal(onProgress: (pct: number) => void): Promise<void> {
  report = onProgress;
  // The menu may be closed and reopened meanwhile: join the running download, don't start another.
  installing ??= download(MODEL_CACHE, MODEL_FILES, (pct) => report(pct)).finally(() => {
    installing = null;
  });
  return installing;
}

export async function download(cacheName: string, files: ModelFile[], onProgress: (pct: number) => void): Promise<void> {
  const cache = await caches.open(cacheName);
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  let done = 0;
  for (const { url, bytes } of files) {
    if (await cache.match(url)) {
      done += bytes;
      continue;
    }
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error("model download failed");
    let got = 0;
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, out) {
          got += chunk.byteLength;
          onProgress(Math.floor(((done + got) / total) * 100));
          out.enqueue(chunk);
        },
        // A connection cut short must not leave half a file in the cache.
        flush() {
          if (got !== bytes) throw new Error("model file incomplete");
        },
      }),
    );
    await cache.put(url, new Response(counted));
    done += bytes;
  }
}

type OutMsg =
  | { type: "ready" }
  | { type: "error" }
  | { type: "result"; session: number; finals: string; interim: string };

let worker: Worker | null = null;
let session = 0;
let active: { onResult: (finals: string, interim: string) => void; fail: (reason: StopReason) => void } | null = null;

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("../workers/recognizer.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<OutMsg>) => {
      const msg = e.data;
      if (msg.type === "result" && msg.session === session) active?.onResult(msg.finals, msg.interim);
      else if (msg.type === "error") drop();
    };
    worker.onerror = drop;
  }
  return worker;
}

/** The recognizer broke: free it, so the next start loads a fresh one. */
function drop() {
  worker?.terminate();
  worker = null;
  active?.fail("error");
}

/** Load the model ahead of the start click (it takes a few seconds). */
export function prepareLocal(): void {
  getWorker().postMessage({ type: "load" });
}

// Collects the microphone's 128-sample blocks into about 0.1 s and passes them on.
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(Math.ceil(sampleRate / 10 / 128) * 128); this.n = 0; }
  process([input]) {
    if (!input[0]) return true;
    this.buf.set(input[0], this.n);
    this.n += input[0].length;
    if (this.n >= this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    return true;
  }
});`;

/** The browser's clean-up is made for calls: in a test it cut most of the speech before we heard it. */
export const openMicrophone = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });

/** Hands over what the microphone hears, about 0.1 s at a time. */
export async function hearMicrophone(audio: AudioContext, mic: MediaStream, onSound: (samples: Float32Array<ArrayBuffer>) => void) {
  const tapUrl = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
  try {
    await audio.audioWorklet.addModule(tapUrl);
  } finally {
    URL.revokeObjectURL(tapUrl);
  }
  if (audio.state === "closed") return;
  const tap = new AudioWorkletNode(audio, "tap", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
  tap.port.onmessage = (e: MessageEvent<Float32Array<ArrayBuffer>>) => onSound(e.data);
  audio.createMediaStreamSource(mic).connect(tap);
  await audio.resume();
}

export function startLocal(
  onResult: (finals: string, interim: string) => void,
  onReady: () => void,
  onStop: (reason: StopReason) => void,
  /** Everything heard, for whoever else needs the microphone. */
  onSound: (samples: Float32Array<ArrayBuffer>, rate: number) => void = () => {},
): RecognitionHandle {
  const id = ++session;
  // Made during the click: browsers keep audio paused otherwise.
  const audio = new AudioContext();
  let mic: MediaStream | null = null;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    mic?.getTracks().forEach((t) => t.stop());
    audio.close().catch(() => {});
    if (session === id) active = null;
    worker?.postMessage({ type: "stop" });
  };
  const fail = (reason: StopReason) => {
    if (stopped) return;
    stop();
    onStop(reason);
  };
  active = { onResult, fail };
  getWorker().postMessage({ type: "start", session: id });

  const listen = async () => {
    const stream = await openMicrophone();
    mic = stream;
    // Stopped while the permission question was open: let go of the microphone.
    if (stopped) return stream.getTracks().forEach((t) => t.stop());
    onReady();
    stream.getTracks().forEach((t) => (t.onended = () => fail("error")));
    await hearMicrophone(audio, stream, (samples) => {
      if (stopped) return;
      onSound(samples, audio.sampleRate);
      worker?.postMessage({ type: "audio", session: id, rate: audio.sampleRate, samples }, [samples.buffer]);
    });
  };
  listen().catch((e: unknown) => fail(e instanceof DOMException && e.name === "NotAllowedError" ? "denied" : "error"));
  return { stop };
}

/**
 * Korean speech → exact text with times, on this device (tinyasr, WebAssembly; public/exact-engine).
 * Works a little behind the speaker. It keeps a few seconds of sound at a time, stores none and sends none.
 * The model files are read from the browser cache that src/lib/exactSpeech.ts filled.
 */
import { resampler, type TimedWord } from "../lib/exact";
import { EXACT_CACHE, EXACT_FILES } from "../lib/speechModel";

interface Engine {
  memory: WebAssembly.Memory;
  tinyasr_alloc(n: number): number;
  tinyasr_dealloc(p: number, n: number): void;
  tinyasr_load(asr: number, asrLen: number, vad: number, vadLen: number, err: number, errLen: number): number;
  tinyasr_file_new(models: number, lang: number, beam: number, err: number, errLen: number): number;
  tinyasr_file_push(file: number, pcm: number, n: number): void;
  tinyasr_file_finish(file: number): void;
  tinyasr_file_next(file: number): number;
  tinyasr_file_free(file: number): void;
}

type InMsg =
  | { type: "audio"; session: number; rate: number; samples: Float32Array }
  | { type: "finish"; session: number }
  | { type: "cancel"; session: number };

interface Loaded {
  x: Engine;
  models: number;
  ko: number;
}

const ERR = 512;
let err = 0;

function put(x: Engine, bytes: Uint8Array): number {
  const p = x.tinyasr_alloc(bytes.length);
  new Uint8Array(x.memory.buffer).set(bytes, p);
  return p;
}

async function engine(): Promise<Engine> {
  const env = { now: () => performance.now() / 1000 };
  for (const name of ["tinyasr-relaxed.wasm", "tinyasr.wasm"]) {
    const res = await fetch(`${self.location.origin}/exact-engine/${name}`);
    if (!res.ok) throw new Error("engine missing");
    const bytes = await res.arrayBuffer();
    // Without relaxed SIMD the faster build doesn't pass.
    if (WebAssembly.validate(bytes)) return (await WebAssembly.instantiate(bytes, { env })).instance.exports as unknown as Engine;
  }
  throw new Error("engine not supported");
}

async function load(): Promise<Loaded> {
  const x = await engine();
  const cache = await caches.open(EXACT_CACHE);
  const unpack = async (url: string) => {
    const file = await cache.match(url);
    if (!file?.body) throw new Error("model missing");
    return new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  };
  const [asr, vad] = await Promise.all(EXACT_FILES.map((f) => unpack(f.url)));
  err = x.tinyasr_alloc(ERR);
  const a = put(x, asr);
  const v = put(x, vad);
  const models = x.tinyasr_load(a, asr.length, v, vad.length, err, ERR);
  x.tinyasr_dealloc(a, asr.length);
  x.tinyasr_dealloc(v, vad.length);
  if (!models) throw new Error("model not accepted");
  return { x, models, ko: put(x, new TextEncoder().encode("ko\0")) };
}

interface Session {
  file: number;
  words: TimedWord[];
  toRate: (piece: Float32Array) => Float32Array;
  /** Seconds of sound worked through. */
  at: number;
}

let loading: Promise<Loaded> | null = null;
const sessions = new Map<number, Session>();

function drain(x: Engine, s: Session) {
  for (let p; (p = x.tinyasr_file_next(s.file)); ) {
    const all = new Uint8Array(x.memory.buffer);
    s.words.push(...(JSON.parse(new TextDecoder().decode(all.slice(p, all.indexOf(0, p)))) as TimedWord[]));
  }
}

async function handle(msg: InMsg) {
  const { x, models, ko } = await (loading ??= load());
  let s = sessions.get(msg.session);
  if (msg.type === "audio") {
    if (!s) {
      const file = x.tinyasr_file_new(models, ko, 0, err, ERR);
      if (!file) throw new Error("no session");
      sessions.set(msg.session, (s = { file, words: [], toRate: resampler(msg.rate), at: 0 }));
    }
    const pcm = s.toRate(msg.samples);
    if (pcm.length === 0) return;
    const p = put(x, new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
    x.tinyasr_file_push(s.file, p, pcm.length);
    x.tinyasr_dealloc(p, pcm.byteLength);
    drain(x, s);
    s.at += msg.samples.length / msg.rate;
    self.postMessage({ type: "progress", session: msg.session, at: s.at });
    return;
  }
  if (msg.type === "finish") {
    if (s) {
      x.tinyasr_file_finish(s.file);
      drain(x, s);
    }
    self.postMessage({ type: "words", session: msg.session, words: s?.words ?? [] });
  }
  if (s) x.tinyasr_file_free(s.file);
  sessions.delete(msg.session);
}

// One message at a time, in order: what is said while the model loads is heard right after.
let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<InMsg>) => {
  queue = queue.then(() => handle(e.data)).catch(() => self.postMessage({ type: "error" }));
};

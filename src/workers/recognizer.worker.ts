/**
 * Korean speech → text on this device (sherpa-onnx streaming Zipformer, WebAssembly).
 * Audio comes in from src/lib/localSpeech.ts and is never stored or sent anywhere.
 * The model files are read from the browser cache that localSpeech.ts filled.
 */
import { MODEL_CACHE, MODEL_FILES, modelUrl } from "../lib/speechModel";

interface Stream {
  acceptWaveform(sampleRate: number, samples: Float32Array): void;
  free(): void;
}
interface Recognizer {
  createStream(): Stream;
  isReady(s: Stream): boolean;
  decode(s: Stream): void;
  isEndpoint(s: Stream): boolean;
  reset(s: Stream): void;
  getResult(s: Stream): { text: string };
}
interface Engine {
  wasmBinary: ArrayBuffer;
  print: () => void;
  printErr: () => void;
  FS: { writeFile(path: string, data: Uint8Array): void; unlink(path: string): void };
}

type InMsg =
  | { type: "load" }
  | { type: "start"; session: number }
  | { type: "audio"; session: number; rate: number; samples: Float32Array }
  | { type: "stop" };

let recognizer: Recognizer | null = null;

async function load(): Promise<Recognizer> {
  const base = `${self.location.origin}/speech-engine/`;
  const [{ default: createEngine }, { createOnlineRecognizer }, wasmBinary] = await Promise.all([
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}engine.js`),
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}asr.js`),
    fetch(`${base}engine.wasm`).then((r) => {
      if (!r.ok) throw new Error("engine missing");
      return r.arrayBuffer();
    }),
  ]);
  const engine = { wasmBinary, print: () => {}, printErr: () => {} } as unknown as Engine;
  await createEngine(engine);
  const cache = await caches.open(MODEL_CACHE);
  for (const { name } of MODEL_FILES) {
    const file = await cache.match(modelUrl(name));
    if (!file) throw new Error("model missing");
    engine.FS.writeFile(`/${name}`, new Uint8Array(await file.arrayBuffer()));
  }
  const [encoder, decoder, joiner, tokens] = MODEL_FILES.map((f) => `/${f.name}`);
  const rec: Recognizer = createOnlineRecognizer(engine, {
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { transducer: { encoder, decoder, joiner }, tokens, numThreads: 1, provider: "cpu", debug: 0 },
    // Keeps a few candidates until later words settle them; the default (greedy) misheard more
    // and left the star stuck on a real recording.
    decodingMethod: "modified_beam_search",
    maxActivePaths: 4,
    // A pause confirms the text so far. Never cut someone who is still talking (rule 3 = 2 minutes).
    enableEndpoint: 1,
    rule1MinTrailingSilence: 2.4,
    rule2MinTrailingSilence: 1.2,
    rule3MinUtteranceLength: 120,
  });
  // The recognizer holds its own copy now.
  MODEL_FILES.forEach((f) => engine.FS.unlink(`/${f.name}`));
  return rec;
}

let stream: Stream | null = null;
let current = 0;
let finals = "";
let shown = "";

function hear(rec: Recognizer, s: Stream, rate: number, samples: Float32Array) {
  s.acceptWaveform(rate, samples);
  while (rec.isReady(s)) rec.decode(s);
  const text = rec.getResult(s).text.trim();
  let interim = text;
  if (rec.isEndpoint(s)) {
    if (text) finals += ` ${text}`;
    interim = "";
    rec.reset(s);
  }
  const now = `${finals}\n${interim}`;
  if (now === shown) return;
  shown = now;
  self.postMessage({ type: "result", session: current, finals, interim });
}

async function handle(msg: InMsg) {
  if (msg.type === "stop") {
    stream?.free();
    stream = null;
    return;
  }
  if (msg.type === "audio") {
    if (recognizer && stream && msg.session === current) hear(recognizer, stream, msg.rate, msg.samples);
    return;
  }
  const rec = (recognizer ??= await load());
  if (msg.type === "load") self.postMessage({ type: "ready" });
  else {
    stream?.free();
    stream = rec.createStream();
    current = msg.session;
    finals = "";
    shown = "\n";
  }
}

// One message at a time, in order: words said while the model is still loading are heard right after.
let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<InMsg>) => {
  queue = queue.then(() => handle(e.data)).catch(() => self.postMessage({ type: "error" }));
};

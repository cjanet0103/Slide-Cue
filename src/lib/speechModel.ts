/** The Korean speech model: files, fixed version, and where the browser keeps them. */
export const MODEL_CACHE = "slidecue-speech-ko-2024-06-16";

// Pinned to one commit, so the files can't change under us (Apache-2.0).
const BASE =
  "https://huggingface.co/k2-fsa/sherpa-onnx-streaming-zipformer-korean-2024-06-16/resolve/84fd200583460a3adb7f68b8dd6a740359a775ff/";

/** Order matters: encoder, decoder, joiner, tokens (see recognizer.worker.ts). */
export const MODEL_FILES = [
  { name: "encoder-epoch-99-avg-1.int8.onnx", bytes: 126_968_852 },
  { name: "decoder-epoch-99-avg-1.int8.onnx", bytes: 2_844_692 },
  { name: "joiner-epoch-99-avg-1.int8.onnx", bytes: 2_581_421 },
  { name: "tokens.txt", bytes: 60_246 },
].map((f) => ({ ...f, url: BASE + f.name }));

/** The exact Korean model for 연습 결과 (tinyasr, Apache-2.0) and the finder of speech it needs. Order matters (exact.worker.ts). */
export const EXACT_CACHE = "slidecue-exact-ko-688bb32";
const EXACT_BASE = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/";
export const EXACT_FILES = [
  { url: `${EXACT_BASE}ko.tzf.gz`, bytes: 37_771_646 },
  { url: `${EXACT_BASE}silero_vad.onnx.gz`, bytes: 1_936_861 },
];

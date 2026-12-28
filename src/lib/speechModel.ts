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
];

export const modelUrl = (name: string) => BASE + name;

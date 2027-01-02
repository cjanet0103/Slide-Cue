import { afterEach, beforeEach, expect, it, vi } from "vitest";

const update = vi.fn(async () => 1);
vi.mock("./db", () => ({ db: { runs: { update } } }));

/** Stands in for exact.worker.ts: `answer` is what it says to "finish". */
let answer: object;
class FakeWorker {
  onmessage: ((e: { data: object }) => void) | null = null;
  onerror = null;
  terminate() {}
  postMessage(msg: { type: string; session: number }) {
    if (msg.type === "finish") queueMicrotask(() => this.onmessage?.({ data: { session: msg.session, ...answer } }));
  }
}
const WORDS = {
  type: "words",
  words: [
    { text: "첫", start: 0, end: 0.4 },
    { text: "장입니다.", start: 0.5, end: 0.9 },
    { text: "둘째", start: 1.2, end: 1.5 },
    { text: "장입니다.", start: 1.6, end: 2 },
  ],
};
const settle = () => new Promise((done) => setTimeout(done, 5));

/** Two slides, a second of sound on each. */
async function rehearse() {
  const { startExact } = await import("./exactSpeech");
  const exact = startExact(0, false);
  exact.hear(new Float32Array(16_000), 16_000);
  exact.turnTo(1);
  exact.hear(new Float32Array(16_000), 16_000);
  return exact;
}

beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
  update.mockClear();
  answer = WORDS;
});
afterEach(() => vi.unstubAllGlobals());

it("adds the exact text, slide by slide, once the run is stored and not before", async () => {
  let stored: (saved: boolean) => void = () => {};
  (await rehearse()).finish("run", new Promise((done) => (stored = done)), ["첫 장 입니다", "둘째 장입니다"]);
  await settle();
  expect(update).not.toHaveBeenCalled();
  stored(true);
  await settle();
  expect(update).toHaveBeenCalledExactlyOnceWith("run", {
    exact: [
      { slide: 0, text: "첫 장입니다." },
      { slide: 1, text: "둘째 장입니다." },
    ],
  });
});

it("leaves the run as it is when it breaks, when nothing was stored, and when it is called off", async () => {
  (await rehearse()).finish("nothing to save", Promise.resolve(false), ["", ""]);
  await settle();
  (await rehearse()).cancel();
  answer = { type: "error" };
  (await rehearse()).finish("broken", Promise.resolve(true), ["", ""]);
  await settle();
  expect(update).not.toHaveBeenCalled();
});

it("works again after it broke", async () => {
  answer = { type: "error" };
  (await rehearse()).finish("broken", Promise.resolve(true), ["", ""]);
  await settle();
  answer = WORDS;
  (await rehearse()).finish("next", Promise.resolve(true), ["", ""]);
  await settle();
  expect(update).toHaveBeenCalledOnce();
});

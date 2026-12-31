import { afterEach, expect, test, vi } from "vitest";
import { startLocal } from "./localSpeech";

/** The browser's parts it needs; `answer` stands for the "allow the microphone?" question. */
function browser(answer: Promise<unknown>) {
  vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
  vi.stubGlobal("AudioContext", class {
    sampleRate = 48000;
    audioWorklet = { addModule: async () => {} };
    createMediaStreamSource = () => ({ connect() {} });
    resume = async () => {};
    close = async () => {};
  });
  vi.stubGlobal("AudioWorkletNode", class { port = {}; });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => answer } });
}
const settle = () => new Promise((r) => setTimeout(r, 5));
afterEach(() => vi.unstubAllGlobals());

test("ready only once the microphone is allowed", async () => {
  let allow: (stream: unknown) => void = () => {};
  browser(new Promise((r) => (allow = r)));
  const ready = vi.fn();
  const handle = startLocal(() => {}, ready, () => {});
  await settle();
  expect(ready).not.toHaveBeenCalled();
  allow({ getTracks: () => [{ stop() {} }] });
  await settle();
  expect(ready).toHaveBeenCalledTimes(1);
  handle.stop();
});

test("refused: says so and is never ready", async () => {
  browser(Promise.reject(new DOMException("no", "NotAllowedError")));
  const ready = vi.fn();
  const stop = vi.fn();
  startLocal(() => {}, ready, stop);
  await settle();
  expect(ready).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledWith("denied");
});

test("given up while the question was open: lets go of the microphone", async () => {
  let allow: (stream: unknown) => void = () => {};
  browser(new Promise((r) => (allow = r)));
  const ready = vi.fn();
  const release = vi.fn();
  startLocal(() => {}, ready, () => {}).stop();
  allow({ getTracks: () => [{ stop: release }] });
  await settle();
  expect(ready).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalled();
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startRecognition, unsupportedReason } from "./speech";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const brands = (...names: string[]) => ({ brands: names.map((brand) => ({ brand })) });

describe("unsupportedReason", () => {
  it.each([
    ["Safari on a Mac", { userAgent: `${MAC} Version/26.0 Safari/605.1.15`, maxTouchPoints: 0 }, "other-browser"],
    ["Safari on an iPad (says Macintosh)", { userAgent: `${MAC} Version/26.0 Safari/605.1.15`, maxTouchPoints: 5 }, "ipad"],
    ["Chrome on an iPad", { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) CriOS/140.0", maxTouchPoints: 5 }, "ipad"],
    ["Chrome", { userAgent: `${MAC} Chrome/138.0`, maxTouchPoints: 0, userAgentData: brands("Chromium", "Google Chrome") }, "chrome-unsupported"],
    ["Edge without on-device speech", { userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/150.0 Edg/150.0", maxTouchPoints: 10, userAgentData: brands("Chromium", "Microsoft Edge") }, "other-browser"],
  ])("%s", (_, nav, reason) => {
    expect(unsupportedReason(nav)).toBe(reason);
  });
});

describe("startRecognition", () => {
  class FakeRecognition {
    static made: FakeRecognition[] = [];
    processLocally?: boolean;
    onresult: ((e: unknown) => void) | null = null;
    onerror: ((e: { error: string }) => void) | null = null;
    onend: (() => void) | null = null;
    constructor() {
      FakeRecognition.made.push(this);
    }
    start() {}
    stop() {
      this.onend?.();
    }
    abort() {}
    hear(text: string, isFinal: boolean) {
      this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
    }
    breakWith(error: string) {
      this.onerror?.({ error });
      this.onend?.();
    }
  }
  const last = () => FakeRecognition.made[FakeRecognition.made.length - 1];
  const begin = () => {
    const calls = { text: [] as string[], stops: [] as string[] };
    const handle = startRecognition({
      lang: "en",
      onResult: (finals, interim) => calls.text.push(`${finals}|${interim}`),
      onReady: () => {}, onStop: (r) => calls.stops.push(r),
    })!;
    return { ...calls, handle };
  };

  beforeEach(() => {
    FakeRecognition.made = [];
    vi.stubGlobal("window", { SpeechRecognition: FakeRecognition });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("stays on the device, whatever goes wrong", () => {
    const r = begin();
    last().breakWith("no-speech");
    last().breakWith("network");
    expect(FakeRecognition.made.map((m) => m.processLocally)).toEqual([true, true]);
    expect(r.stops).toEqual(["error"]);
  });

  it("keeps words that were never confirmed when a session ends", () => {
    const r = begin();
    last().hear("almost done", false);
    last().onend?.();
    last().hear("next", false);
    expect(r.text.at(-1)).toBe(" almost done|next");
  });

  it("keeps going through many short sentences, but gives up when nothing is ever heard", () => {
    const r = begin();
    for (let i = 0; i < 60; i++) {
      last().hear("sentence", true);
      last().onend?.();
    }
    expect(r.stops).toEqual([]);
    for (let i = 0; i < 30; i++) last().onend?.();
    expect(r.stops).toEqual(["error"]);
  });

  it("doesn't listen while paused", () => {
    const { handle } = begin();
    handle.setPaused!(true);
    expect(FakeRecognition.made).toHaveLength(1);
    handle.setPaused!(false);
    expect(FakeRecognition.made).toHaveLength(2);
    handle.stop();
    expect(FakeRecognition.made).toHaveLength(2);
  });
});

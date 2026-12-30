import { afterEach, describe, expect, it, vi } from "vitest";
import { readLang, readSwitch, writeLang, writeSwitch } from "./prefs";

function storage(blocked = false) {
  const kept = new Map<string, string>();
  const guard = () => {
    if (blocked) throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (guard(), kept.get(k) ?? null),
    setItem: (k: string, v: string) => (guard(), kept.set(k, v)),
  });
  return kept;
}

afterEach(() => vi.unstubAllGlobals());

describe("rehearsal settings", () => {
  it("are on, in the script's language, until changed", () => {
    storage();
    expect([readSwitch("tracking"), readSwitch("autoAdvance"), readSwitch("audience"), readLang()]).toEqual([true, true, true, "auto"]);
    expect(readSwitch("fullscreen")).toBe(false); // only when asked for
  });

  it("keep the names older versions saved them under", () => {
    storage().set("slidecue.autoAdvance", "0");
    expect(readSwitch("autoAdvance")).toBe(false);
    expect(readSwitch("tracking")).toBe(true);
  });

  it("ignore a language that isn't offered", () => {
    storage().set("slidecue.lang", "fr");
    expect(readLang()).toBe("auto");
    writeLang("en");
    expect(readLang()).toBe("en");
  });

  it("last until reload when storage is blocked", () => {
    storage(true);
    writeSwitch("tracking", false);
    expect(readSwitch("tracking")).toBe(false);
  });
});

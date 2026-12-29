import { describe, expect, it, vi } from "vitest";
import { isDark, THEME_SCRIPT, themePref } from "./theme";

describe("screen theme", () => {
  it("is light until chosen otherwise", () => {
    expect(themePref(null)).toBe("light");
    expect(themePref("blue")).toBe("light");
    expect(isDark("light", true)).toBe(false);
  });

  it("paints first what the app then keeps", () => {
    for (const stored of [null, "light", "dark", "system"])
      for (const deviceDark of [true, false]) {
        const documentElement = { dataset: {} as Record<string, string> };
        vi.stubGlobal("localStorage", { getItem: () => stored });
        vi.stubGlobal("matchMedia", () => ({ matches: deviceDark }));
        vi.stubGlobal("document", { documentElement });
        new Function(THEME_SCRIPT)();
        expect(documentElement.dataset.theme === "dark").toBe(isDark(themePref(stored), deviceDark));
      }
    vi.unstubAllGlobals();
  });
});

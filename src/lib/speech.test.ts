import { describe, expect, it } from "vitest";
import { unsupportedReason } from "./speech";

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

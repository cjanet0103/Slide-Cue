import { describe, expect, it } from "vitest";
import { estimatedShare } from "./estimate";

describe("estimatedShare", () => {
  it("starts at nothing and only ever grows", () => {
    expect(estimatedShare(-5, 1000)).toBe(0);
    let last = 0;
    for (let t = 50; t < 3000; t += 50) {
      const now = estimatedShare(t, 1000);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
  });
  it("is most of the way at the usual time, without a jump", () => {
    expect(estimatedShare(1000, 1000)).toBeCloseTo(0.8);
    expect(estimatedShare(1001, 1000)).toBeCloseTo(0.8008, 3);
  });
  it("never says it is done", () => {
    expect(estimatedShare(1e9, 1000)).toBeLessThanOrEqual(0.99);
  });
});

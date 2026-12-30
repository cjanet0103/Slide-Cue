import { describe, expect, it } from "vitest";
import { runResults } from "./results";
import { SAMPLE_SCRIPT, sampleRun } from "./sample";

describe("sample talk", () => {
  it("shows one of each kind and a pace for every slide", () => {
    const { slides } = runResults(SAMPLE_SCRIPT, sampleRun(0));
    expect(slides.map((s) => s.findings.map((f) => f.kind))).toEqual([
      [], ["missed"], ["different"], [], ["tangled"], [], [], [],
    ]);
    const paces = slides.map((s) => s.pace!);
    expect(paces.every((p) => Math.abs(p) < 3)).toBe(true);
    expect(paces.some((p) => p > 1) && paces.some((p) => p < -1)).toBe(true);
  });
});

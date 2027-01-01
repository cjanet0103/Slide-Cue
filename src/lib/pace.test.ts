import { expect, it } from "vitest";
import { paceOf, spokenSize } from "./pace";

it("counts numbers the way they are read", () => {
  const read = { "30%": 5, "13": 2, "10": 1, "2026": 5, "4,500원": 5, "1,234,567": 12, "3.5배": 4, "0": 1, "010": 3, "100000000": 2 };
  for (const [text, n] of Object.entries(read)) expect([text, spokenSize(text, "ko")]).toEqual([text, n]);
  expect(spokenSize("IR 자료를 봐요.", "ko")).toBe(7);
  expect(spokenSize("It's 3.5 times faster, really.", "en")).toBe(5);
});

it("stands inside -1…1 only at a pace that is easy to listen to", () => {
  const at = (perMinute: number, seconds = 60) => paceOf((perMinute * seconds) / 60, seconds * 1000, "ko");
  expect(at(310)).toBeCloseTo(0);
  for (const easy of [275, 345]) expect(Math.abs(at(easy))).toBeLessThan(1);
  for (const off of [265, 355]) expect(Math.abs(at(off))).toBeGreaterThan(1);
  expect(at(410)).toBeGreaterThan(2);
  expect(at(220)).toBeLessThan(-2);
  // Three seconds of silence after a five-second line is no plunge.
  expect(paceOf(25, 8000, "ko")).toBeGreaterThan(-3);
  expect(Math.abs(paceOf(130, 60_000, "en"))).toBeLessThan(1);
});

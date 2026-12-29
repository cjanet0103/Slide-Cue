import { expect, it } from "vitest";
import { smoothPath } from "./curve";

it("passes through every point without a corner or a sudden change of bend", () => {
  const ys = [50, 90, 10, 40, 45, 45];
  const path = smoothPath(ys.map((y, i) => ({ x: i * 10, y })));
  const v = path.replace(/[MC]/g, " ").trim().split(/\s+/).map(Number);
  const y = v.filter((_, i) => i % 2 === 1);
  ys.forEach((p, i) => expect(y[i * 3]).toBe(p));
  for (let i = 3; i < y.length - 1; i += 3) {
    expect(y[i] - y[i - 1]).toBeCloseTo(y[i + 1] - y[i], 1);
    expect(y[i] - 2 * y[i - 1] + y[i - 2]).toBeCloseTo(y[i + 2] - 2 * y[i + 1] + y[i], 1);
  }
  expect(smoothPath([{ x: 0, y: 5 }])).toBe("");
});

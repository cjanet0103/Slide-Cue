import { describe, expect, it } from "vitest";
import { MAX_SIZE, onFolder, placeOnTop, pullCorner, settle, type Sticker } from "./stickers";

const star: Sticker = { id: "a", kind: "star", x: 240, y: 150, size: 1, turn: 0 };

describe("stickers on a folder", () => {
  it("stay where they were put, but never stick out over the edge", () => {
    expect(settle(star)).toEqual(star);
    expect(settle({ ...star, x: 470, y: 268 })).toMatchObject({ x: 468 - 46, y: 262 - 46 });
    // Turned by 45 degrees it needs more room.
    expect(settle({ ...star, x: 0, turn: 45 }).x).toBeCloseTo(12 + 46 * Math.SQRT2);
  });

  it("come off when let go outside", () => {
    expect(onFolder({ x: 240, y: 100 })).toBe(true);
    expect(onFolder({ x: 240, y: 300 })).toBe(false);
  });

  it("lie on top once touched", () => {
    const list = placeOnTop([star, { ...star, id: "b" }], star);
    expect(list.map((s) => s.id)).toEqual(["b", "a"]);
  });

  it("grow and turn with their corner", () => {
    const from = { x: 290, y: 150 };
    expect(pullCorner(star, from, { x: 340, y: 150 })).toEqual({ size: 2, turn: 0 });
    expect(pullCorner(star, from, { x: 240, y: 200 }).turn).toBeCloseTo(90);
    expect(pullCorner(star, from, { x: 290, y: 152 }).turn).toBe(0); // snaps upright
    expect(pullCorner(star, from, { x: 900, y: 150 }).size).toBe(MAX_SIZE);
  });
});

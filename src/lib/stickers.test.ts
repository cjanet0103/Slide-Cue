import { describe, expect, it } from "vitest";
import { LETTERS } from "./letters";
import { stickerBox, freeSpot, LETTER_KEYS, letterKind, MAX_SIZE, nextLetter, onFolder, placeOnTop, pullCorner, settle, type Sticker } from "./stickers";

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

  it("letters tapped one after another make a word, then a new line", () => {
    expect(LETTER_KEYS.every((k) => LETTERS[k])).toBe(true);
    let list: Sticker[] = [star];
    for (const [i, c] of [..."CAPSTONEDESIGN2027"].entries()) {
      const kind = letterKind("black", c);
      const spot = nextLetter(list, kind)!;
      list = placeOnTop(list, { id: `${i}`, kind, turn: 0, ...spot });
    }
    const letters = list.slice(1);
    const rows = [...new Set(letters.map((s) => s.y))];
    expect(rows).toHaveLength(2);
    for (const y of rows) {
      const row = letters.filter((s) => s.y === y).map((s) => s.x);
      expect(row).toEqual([...row].sort((a, b) => a - b));
    }
    // No room below: the caller finds another spot.
    expect(nextLetter([{ ...star, kind: letterKind("key", "A"), x: 440, y: 225 }], letterKind("key", "B"))).toBeUndefined();
  });

  it("a tapped sticker doesn't cover a word already there", () => {
    let list: Sticker[] = [];
    for (const c of "DESIGN") {
      const kind = letterKind("black", c);
      list = placeOnTop(list, { id: c + list.length, kind, turn: 0, ...nextLetter(list, kind)! });
    }
    for (const kind of ["medal", "smile", "star"] as const) {
      const spot = freeSpot(list, kind);
      const box = stickerBox(kind);
      const covered = list.filter((s) => {
        const other = stickerBox(s.kind);
        return (
          Math.abs(spot.x - s.x) < (box.w + other.w * s.size) / 2 &&
          Math.abs(spot.y - s.y) < (box.h + other.h * s.size) / 2
        );
      });
      expect(covered).toEqual([]);
      list = placeOnTop(list, { id: kind, kind, size: 1, turn: 0, ...spot });
    }
  });

  it("grow and turn with their corner", () => {
    const from = { x: 290, y: 150 };
    expect(pullCorner(star, from, { x: 340, y: 150 })).toEqual({ size: 2, turn: 0 });
    expect(pullCorner(star, from, { x: 240, y: 200 }).turn).toBeCloseTo(90);
    expect(pullCorner(star, from, { x: 290, y: 152 }).turn).toBe(0); // snaps upright
    expect(pullCorner(star, from, { x: 900, y: 150 }).size).toBe(MAX_SIZE);
  });
});

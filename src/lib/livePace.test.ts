import { expect, it } from "vitest";
import { hear, NO_PACE, type LivePace } from "./livePace";

/** Talks at a steady pace (syllables a minute), heard three times a second. */
function talk(p: LivePace, from: number, perMinute: number, seconds: number, size = p.heard.at(-1)?.size ?? 0) {
  const words = new Set<string | null>();
  for (let t = 0; t <= seconds * 1000; t += 333) {
    p = hear(p, from + t, size + (perMinute * t) / 60_000, "ko");
    words.add(p.word);
  }
  return { p, end: from + seconds * 1000, words };
}

it("tells fast, easy and slow, and nothing before there is enough", () => {
  expect(talk(NO_PACE, 0, 420, 4).p.word).toBeNull();
  expect(talk(NO_PACE, 0, 420, 15).p.word).toBe("fast");
  expect(talk(NO_PACE, 0, 300, 15).p.word).toBe("good");
  expect(talk(NO_PACE, 0, 180, 15).p.word).toBe("slow");
});

it("notices speeding up and calming down within the window", () => {
  const calm = talk(NO_PACE, 0, 300, 20);
  const quick = talk(calm.p, calm.end, 450, 12);
  expect(quick.p.word).toBe("fast");
  expect(talk(quick.p, quick.end, 300, 14).p.word).toBe("good");
});

it("doesn't flicker at the edge", () => {
  // 350 is the edge itself: just inside or outside, it stays with what it said
  const on = talk(NO_PACE, 0, 355, 30);
  expect([...on.words]).toEqual([null, "good"]);
});

it("starts anew after a pause instead of calling it slow", () => {
  const before = talk(NO_PACE, 0, 300, 15);
  const after = hear(before.p, before.end + 6000, 80, "ko");
  expect(after).toMatchObject({ word: null, heard: [{ size: 80 }] });
});

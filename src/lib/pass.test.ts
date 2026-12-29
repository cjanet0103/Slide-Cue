import { describe, expect, it } from "vitest";
import { daysLeft, passState } from "./pass";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2027, 0, 12);

describe("30-day pass", () => {
  it("is free until bought", () => {
    expect(passState({ freeUsed: false, endsAt: null }, now)).toBe("free");
    expect(passState({ freeUsed: true, endsAt: null }, now)).toBe("used");
  });

  it("ends after its last moment", () => {
    expect(passState({ freeUsed: true, endsAt: now + 1 }, now)).toBe("active");
    expect(passState({ freeUsed: true, endsAt: now }, now)).toBe("ended");
  });

  it("counts the days left", () => {
    expect(daysLeft(now + 30 * DAY, now)).toBe(30);
    expect(daysLeft(now + 30 * DAY + 5000, now)).toBe(30);
    expect(daysLeft(now + 1, now)).toBe(1);
    expect(daysLeft(now - DAY, now)).toBe(0);
  });
});

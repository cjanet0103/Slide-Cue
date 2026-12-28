import { describe, expect, it } from "vitest";
import { byRecent, cardDate, firstYear, monthOf, nameMatches } from "./library";

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

describe("내 발표 list", () => {
  it("puts the last opened deck first; older decks count from their last change", () => {
    const a = { id: "old", updatedAt: 50 };
    const b = { id: "opened", updatedAt: 10, openedAt: 90 };
    const c = { id: "edited", updatedAt: 99, openedAt: 20 };
    expect([a, b, c].sort(byRecent).map((p) => p.id)).toEqual(["opened", "old", "edited"]);
  });

  it("shows the upload day, local time, two digits each", () => {
    expect(cardDate(day(2026, 10, 24))).toBe("2026-10-24");
    expect(cardDate(new Date(2027, 0, 5, 0, 1).getTime())).toBe("2027-01-05");
  });

  it("opens the calendar on the chosen year, else on the year most talks will be in", () => {
    expect(firstYear(new Date(2026, 11, 29), "")).toBe(2027);
    expect(firstYear(new Date(2026, 11, 5), "")).toBe(2026);
    expect(firstYear(new Date(2026, 11, 29), "2024-05")).toBe(2024);
    expect(monthOf(2027, 0)).toBe("2027-01");
  });

  it("finds names whatever the spacing, case or Mac-style letters", () => {
    expect(nameMatches("캡스톤 디자인 Final", "캡스톤디자인")).toBe(true);
    expect(nameMatches("캡스톤 디자인 Final".normalize("NFD"), "디자인 final")).toBe(true);
    expect(nameMatches("캡스톤 디자인", "공모전")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { byRecent, cardDate, firstYear, monthOf, nameMatches, readSort, sortItems, starred, writeSort } from "./library";

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

describe("내 발표 list", () => {
  it("puts the last opened deck first; older decks count from their last change", () => {
    const a = { id: "old", updatedAt: 50 };
    const b = { id: "opened", updatedAt: 10, openedAt: 90 };
    const c = { id: "edited", updatedAt: 99, openedAt: 20 };
    expect([a, b, c].sort(byRecent).map((p) => p.id)).toEqual(["opened", "old", "edited"]);
  });

  it("lists favourites in the order they were added", () => {
    const items = [{ id: "b", starredAt: 2 }, { id: "none" }, { id: "a", starredAt: 1 }, { id: "off", starredAt: undefined }];
    expect(starred(items).map((i) => i.id)).toEqual(["a", "b"]);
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

  it("sorts by name, upload day or last opened, either way round", () => {
    const items = [
      { name: "발표 10", createdAt: 1, updatedAt: 1, openedAt: 30 },
      { name: "발표 2".normalize("NFD"), createdAt: 3, updatedAt: 20 },
      { name: "가나", createdAt: 2, updatedAt: 2, openedAt: 10 },
    ];
    const days = (sort: string) => sortItems(items, readSort(sort)).map((i) => i.createdAt);
    expect(days("name-asc")).toEqual([2, 3, 1]);
    expect(days("name-desc")).toEqual([1, 3, 2]);
    expect(days("created-asc")).toEqual([1, 2, 3]);
    expect(days("recent-desc")).toEqual([1, 3, 2]);
    expect(items.map((i) => i.createdAt)).toEqual([1, 3, 2]);
  });

  it("falls back to last opened first when nothing usable is stored", () => {
    expect(readSort(null)).toEqual({ key: "recent", asc: false });
    expect(readSort("toString-asc")).toEqual({ key: "recent", asc: false });
    expect(readSort(writeSort({ key: "name", asc: true }))).toEqual({ key: "name", asc: true });
  });

  it("finds names whatever the spacing, case or Mac-style letters", () => {
    expect(nameMatches("캡스톤 디자인 Final", "캡스톤디자인")).toBe(true);
    expect(nameMatches("캡스톤 디자인 Final".normalize("NFD"), "디자인 final")).toBe(true);
    expect(nameMatches("캡스톤 디자인", "공모전")).toBe(false);
  });
});

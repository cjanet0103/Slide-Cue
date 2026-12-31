import { describe, expect, it } from "vitest";
import { dayLabel, dayOf, daysLeft, dDay, itemsByDay, litBars, nextTalk, shiftMonth, upcoming, weeksOf } from "./calendar";
import type { Project } from "./db";
import { monthLabel } from "./library";

const deck = (id: string, when?: string, time?: string) => ({ id, name: id, when, time }) as Project;

describe("calendar", () => {
  it("lights the star one bar a day, whole on the day", () => {
    expect([30, 8, 7, 5, 1, 0].map(litBars)).toEqual([0, 0, 1, 3, 7, 8]);
  });

  it("lays a month out in whole weeks, Sunday first", () => {
    const jan = weeksOf("2027-01"); // starts on a Friday
    expect(jan[0]).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(jan).toHaveLength(6);
    expect(weeksOf("2026-02")).toHaveLength(4); // exactly four weeks
  });

  it("goes over the turn of the year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(daysLeft("2027-01-12", "2026-12-31")).toBe(12);
  });

  it("counts down and up", () => {
    expect([dDay(12), dDay(0), dDay(-3)]).toEqual(["D-12", "D-DAY", "D+3"]);
    expect(dayLabel("2027-01-12")).toBe("1월 12일 화요일");
    expect(dayOf(new Date(2027, 0, 5))).toBe("2027-01-05");
  });

  it("puts only talks with a day on the calendar", () => {
    const days = itemsByDay(
      [deck("month only", "2027-01"), deck("late", "2027-01-12", "15:00"), deck("talk", "2027-01-12")],
      [{ id: "e", name: "리허설", day: "2027-01-12", time: "10:00", createdAt: 0 }],
    );
    expect([...days.keys()]).toEqual(["2027-01-12"]);
    expect(days.get("2027-01-12")!.map((i) => i.name)).toEqual(["talk", "리허설", "late"]);
  });

  it("finds the next talk, today included", () => {
    const decks = [deck("past", "2026-12-30"), deck("far", "2027-02-01"), deck("today", "2026-12-31"), deck("month", "2027-01")];
    expect(nextTalk(decks, "2026-12-31")?.id).toBe("today");
    expect(nextTalk(decks, "2027-02-02")).toBeUndefined();
  });

  it("lists what comes, without the talk shown apart", () => {
    const decks = [deck("past", "2026-12-30"), deck("next", "2027-01-05"), deck("far", "2027-02-01"), deck("month", "2027-01")];
    const events = [{ id: "e", name: "리허설", day: "2027-01-10", createdAt: 0 }];
    expect(upcoming(decks, events, "2026-12-31", "next").map((i) => i.id)).toEqual(["e", "far"]);
  });

  it("names a month or a day", () => {
    expect(monthLabel("2027-01")).toBe("2027년 1월");
    expect(monthLabel("2027-01-12")).toBe("2027년 1월 12일");
  });
});

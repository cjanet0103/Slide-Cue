/** Small rules of the 내 발표 list (PRD 3단계): recent order, months, search. */

/** Month of the talk, "2027-01"; with the day once it is known, "2027-01-12". */
export type Month = string;

interface Dated {
  updatedAt: number;
  openedAt?: number;
  when?: Month;
}

/** Decks saved before openedAt existed fall back to when they were last changed. */
export const lastOpened = (p: Dated) => p.openedAt ?? p.updatedAt;

export const byRecent = (a: Dated, b: Dated) => lastOpened(b) - lastOpened(a);

/** 즐겨찾기 in the order they were added, so a new one never moves the others. */
export const starred = <T extends { starredAt?: number }>(items: T[]) =>
  items.filter((i) => i.starredAt).sort((a, b) => a.starredAt! - b.starredAt!);

export function monthLabel(month: Month): string {
  const [y, m, d] = month.split("-").map(Number);
  return `${y}년 ${m}월${d ? ` ${d}일` : ""}`;
}

export const monthOf = (year: number, monthIndex: number): Month => {
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Year the calendar opens on: the chosen one, else this year, or the next once this one is nearly over. */
export const firstYear = (now: Date, picked: Month | "") =>
  picked ? Number(picked.slice(0, 4)) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 15).getFullYear();

/** Day the deck was uploaded, as on the card: "2026-10-24", in the presenter's own time zone. */
export function cardDate(createdAt: number): string {
  const d = new Date(createdAt);
  return `${monthOf(d.getFullYear(), d.getMonth())}-${String(d.getDate()).padStart(2, "0")}`;
}

// Names taken from Mac file names come with Korean letters split apart (NFD).
const searchable = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");

export const nameMatches = (name: string, query: string) => searchable(name).includes(searchable(query));

export type SortKey = "recent" | "name" | "created";
export interface Sort {
  key: SortKey;
  asc: boolean;
}

/** Stored as "name-asc"; anything else is the usual order, last opened first. */
export function readSort(stored: string | null): Sort {
  const [key, way] = (stored ?? "").split("-");
  return key === "name" || key === "created" || key === "recent"
    ? { key, asc: way === "asc" }
    : { key: "recent", asc: false };
}

export const writeSort = (s: Sort) => `${s.key}-${s.asc ? "asc" : "desc"}`;

interface Sortable {
  name: string;
  createdAt: number;
  updatedAt?: number;
  openedAt?: number;
}

/** A folder is never "opened", so 최근 연 순 takes the day it was made. */
export function sortItems<T extends Sortable>(items: T[], { key, asc }: Sort): T[] {
  const time = (p: Sortable) => (key === "created" ? p.createdAt : (p.openedAt ?? p.updatedAt ?? p.createdAt));
  const up = (a: T, b: T) =>
    key === "name"
      ? a.name.normalize("NFC").localeCompare(b.name.normalize("NFC"), "ko", { numeric: true })
      : time(a) - time(b);
  return [...items].sort((a, b) => (asc ? up(a, b) : up(b, a)));
}

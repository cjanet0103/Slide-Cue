/** Small rules of the 내 발표 list (PRD 3단계): recent order, months, search. */

/** Month of the talk, "2027-01". */
export type Month = string;

interface Dated {
  updatedAt: number;
  openedAt?: number;
  when?: Month;
}

/** Decks saved before openedAt existed fall back to when they were last changed. */
export const lastOpened = (p: Dated) => p.openedAt ?? p.updatedAt;

export const byRecent = (a: Dated, b: Dated) => lastOpened(b) - lastOpened(a);

export function monthLabel(month: Month): string {
  const [y, m] = month.split("-").map(Number);
  return `${y}년 ${m}월`;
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

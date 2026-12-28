/**
 * Bold / italic / underline in the script. The script itself stays plain text
 * (speech matching, timing and comparison never see any of this); marks are
 * ranges kept beside it: string indexes into one slide's text, `to` exclusive.
 */
export type MarkStyle = "bold" | "italic" | "underline";

export interface Mark {
  from: number;
  to: number;
  style: MarkStyle;
}

export const MARK_STYLES: MarkStyle[] = ["bold", "italic", "underline"];

/** A stretch of text that looks the same throughout. */
export interface StyledRun {
  text: string;
  styles: MarkStyle[];
}

/** `text` cut wherever its look changes. */
export function toRuns(text: string, marks: Mark[]): StyledRun[] {
  const cuts = new Set([0, text.length]);
  for (const m of marks) for (const at of [m.from, m.to]) if (at > 0 && at < text.length) cuts.add(at);
  const at = [...cuts].sort((a, b) => a - b);
  return at.slice(1).map((to, i) => ({ text: text.slice(at[i], to), styles: stylesAt(marks, at[i]) }));
}

/** The marks of some runs put together again; touching ranges become one. */
export function fromRuns(runs: StyledRun[]): Mark[] {
  return MARK_STYLES.flatMap((style) => {
    const marks: Mark[] = [];
    let at = 0;
    for (const run of runs) {
      const to = at + run.text.length;
      const last = marks[marks.length - 1];
      if (to > at && run.styles.includes(style)) {
        if (last?.to === at) last.to = to;
        else marks.push({ from: at, to, style });
      }
      at = to;
    }
    return marks;
  });
}

export const stylesAt = (marks: Mark[], at: number): MarkStyle[] =>
  MARK_STYLES.filter((style) => marks.some((m) => m.style === style && m.from <= at && at < m.to));

/** The marks inside `from`–`to`, counted from `from`. */
export function sliceMarks(marks: Mark[], from: number, to: number): Mark[] {
  return marks
    .map((m) => ({ ...m, from: Math.max(m.from, from) - from, to: Math.min(m.to, to) - from }))
    .filter((m) => m.from < m.to);
}

/** After `removed` characters at `at` became `added` new ones: the new text is plain, the rest keeps its marks. */
export function replaceInMarks(marks: Mark[], at: number, removed: number, added: number): Mark[] {
  const before = sliceMarks(marks, 0, at);
  const after = sliceMarks(marks, at + removed, Infinity);
  return [...before, ...after.map((m) => ({ ...m, from: m.from + at + added, to: m.to + at + added }))];
}

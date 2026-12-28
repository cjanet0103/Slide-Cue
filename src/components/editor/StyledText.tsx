import type { CSSProperties } from "react";
import { toRuns, type Mark, type MarkStyle } from "@/lib/marks";

/** How marked text looks everywhere outside the edit field (which uses <b>, <i>, <u>). */
export const markCss = (styles: MarkStyle[]): CSSProperties | undefined =>
  styles.length === 0
    ? undefined
    : {
        fontWeight: styles.includes("bold") ? 700 : undefined,
        fontStyle: styles.includes("italic") ? "italic" : undefined,
        textDecoration: styles.includes("underline") ? "underline 1.5px" : undefined,
        textUnderlineOffset: styles.includes("underline") ? "3px" : undefined,
      };

export function StyledText({ text, marks }: { text: string; marks: Mark[] }) {
  if (marks.length === 0) return text;
  return toRuns(text, marks).map((run, i) => (
    <span key={i} style={markCss(run.styles)}>
      {run.text}
    </span>
  ));
}

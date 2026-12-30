"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { breakLines, LINE_EM } from "@/lib/lineBreaks";
import { sliceMarks, toRuns, type Mark } from "@/lib/marks";
import { segmentStarts, splitScript } from "@/lib/scriptSegments";

interface Phrase {
  seg: string;
  marks: Mark[];
}

/** Widths of pieces of text already measured, by letter size, weight and text. */
const widths = new Map<string, number>();
if (typeof document !== "undefined") document.fonts?.addEventListener("loadingdone", () => widths.clear());

/** Measures the pieces not seen before, all at once, with letters drawn like the script's. */
function measure(host: HTMLElement, pieces: { key: string; text: string; bold: boolean }[]) {
  const missing = pieces.filter((p, i) => !widths.has(p.key) && pieces.findIndex((q) => q.key === p.key) === i);
  if (missing.length === 0) return;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;left:0;top:0;height:0;overflow:hidden;font-size:var(--text-script)";
  for (const { text, bold } of missing) {
    const span = document.createElement("span");
    span.style.cssText = `position:absolute;font-weight:${bold ? 700 : 400}`;
    span.textContent = text;
    probe.append(span);
  }
  // Beside the script, not inside it: React and the edit field keep their own children.
  (host.parentElement ?? document.body).append(probe);
  missing.forEach(({ key }, i) => widths.set(key, probe.children[i].getBoundingClientRect().width));
  probe.remove();
}

/** Where each phrase starts a new screen line (string indexes), in a pane `room` wide. */
function phraseBreaks(host: HTMLElement, phrases: Phrase[], room: number, size: number): number[][] {
  const piece = (text: string, bold: boolean) => ({ key: `${size}|${bold}|${text}`, text, bold });
  const space = piece(" ", false);
  const words = phrases.map(({ seg, marks }) =>
    [...seg.matchAll(/\S+/g)].map((m) => ({
      text: m[0],
      from: m.index,
      pieces: toRuns(m[0], sliceMarks(marks, m.index, m.index + m[0].length)).map((run) =>
        piece(run.text, run.styles.includes("bold")),
      ),
    })),
  );
  measure(host, [space, ...words.flat().flatMap((w) => w.pieces)]);
  const width = (p: { key: string }) => widths.get(p.key) ?? 0;
  return words.map((line) =>
    breakLines(
      line.map((w) => w.text),
      line.map((w) => w.pieces.reduce((sum, p) => sum + width(p), 0)),
      width(space),
      room,
      LINE_EM * size,
    ).map((i) => line[i + 1].from),
  );
}

/** Left and right padding of a phrase and of the edit field, plus a pixel for rounding. */
const SIDES = 21;

/** The line breaks of a list of phrases, kept right as the pane or the letters change. */
export function useLineBreaks<T extends HTMLElement>(phrases: Phrase[]): [RefObject<T | null>, number[][]] {
  const ref = useRef<T>(null);
  const [breaks, setBreaks] = useState<number[][]>([]);
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const place = () => {
      const line = list.querySelector("button, div");
      if (!line || !list.clientWidth) return;
      const next = phraseBreaks(list, phrases, list.clientWidth - SIDES, parseFloat(getComputedStyle(line).fontSize));
      setBreaks((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(list);
    document.fonts.addEventListener("loadingdone", place);
    return () => {
      resized.disconnect();
      document.fonts.removeEventListener("loadingdone", place);
    };
  }, [phrases]);
  return [ref, breaks];
}

/** The same line breaks for a whole slide's text in the edit field. */
export function textBreaks(field: HTMLElement, text: string, marks: Mark[]): number[] {
  const starts = segmentStarts(text);
  const phrases = splitScript(text).map((seg, i) => ({ seg, marks: sliceMarks(marks, starts[i], starts[i] + seg.length) }));
  const size = parseFloat(getComputedStyle(field).fontSize);
  return phraseBreaks(field, phrases, field.clientWidth - SIDES, size).flatMap((ends, i) => ends.map((at) => starts[i] + at));
}

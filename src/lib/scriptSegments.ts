/** The space after a sentence. A number that starts a line ("1. 첫째") doesn't end one. */
const SENTENCE_GAP = /(?<=[.!?。？！])(?<!^\s*\d+\.)[^\S\n]+/gm;

/**
 * Splits a slide's script into tracking segments (PRD §4.1).
 * Line breaks always start a new segment, so the presenter controls
 * segmentation by editing line breaks. Within a line, sentences are split
 * after sentence-ending punctuation followed by whitespace.
 */
export function splitScript(text: string): string[] {
  return text
    .split(/\r?\n/)
    .flatMap((line) => line.split(SENTENCE_GAP))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * The script with every sentence on its own line, as it is followed while
 * rehearsing. Same length as before, so marks stay on their words.
 */
export function sentencePerLine(text: string): string {
  return text.replace(SENTENCE_GAP, (gap, at: number) =>
    /\S/.test(text[at + gap.length] ?? "") ? gap.slice(1) + "\n" : gap,
  );
}

/** Where each segment of splitScript starts in the text. */
export function segmentStarts(text: string): number[] {
  let at = 0;
  return splitScript(text).map((segment) => {
    const start = text.indexOf(segment, at);
    at = start + segment.length;
    return start;
  });
}

/**
 * The space after a sentence, also when a quote or bracket closes behind its full stop.
 * Not after a number that starts a line or a bracket ("1. 첫째", "[10. 1차 설문]"), nor inside a date ("2026. 12. 29. 발표").
 */
const SENTENCE_GAP =
  /(?<=[.!?。？！]|\.["'”’)\]」』]+)(?<!(?:^\s*|[[(]\s*)\d+\.)(?<!\d\.[^\S\n]+\d+\.)(?!(?<=\d\.)[^\S\n]+\d)[^\S\n]+/gm;

/** Two Korean sentences typed without a space between them ("했습니다.그래서"). */
const MISSING_GAP = /(?<=[다요죠까][.!?])(?=[가-힣])/g;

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
    .flatMap((sentence) => sentence.split(MISSING_GAP))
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

/** Pasted text as it is stored: every sentence on its own line, so what is saved is what is shown. */
export function breakSentences(text: string): string {
  return sentencePerLine(text.replace(/\r\n?/g, "\n").replace(MISSING_GAP, "\n"));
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

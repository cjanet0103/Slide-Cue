import { placeSections, splitWholeScript, type Section, type SplitResult } from "./scriptAlign";

/**
 * Lines of a pasted script nobody reads out (PRD 6단계): slide headings, rules, stage directions,
 * times and labels. Only whole lines, and only found here: the presenter says which go.
 */
export interface ExtraLine {
  /** Line number in the pasted text, from 0. */
  at: number;
  text: string;
}

interface Heading {
  /** The slide it names; null = none. */
  num: number | null;
  /** What is left of the line without the number. */
  title: string;
  /** Number and title in one pair of brackets: a heading however it ends. */
  sure?: boolean;
}

/** Said, not a title: ends like a sentence. */
const SENTENCE = /([.?!…。？！]|[다요죠까])["'”’)\]]*$/;
const TITLE_MAX = 30;
/** No letter or digit in it: "---", "/]=]==]". */
const RULE = /^[^\p{L}\p{N}]+$|^```/u;
const LABEL = /^(발표자|담당자?|작성자|제목|슬라이드 제목|(예상|소요|발표)?\s*시간|메모|노트|참고|키워드|speaker|time|notes?|title)\s*[:：]/i;
const EMPTY_LABEL = /^(발표\s*)?(대본|스크립트|멘트|script)\s*[:：]?$/i;
const TIME = /^약?\s*(\d+\s*분)?\s*(\d+\s*초)?$|^\d{1,2}:\d{2}(\s*[-~–]\s*\d{1,2}:\d{2})?$/;
/** A time behind a title: "표지 0:20", "표지 (30초)", "표지 - 1:10~1:40". */
const CLOCK = String.raw`\d{1,2}:\d{2}(?:\s*[-~–]\s*\d{1,2}:\d{2})?`;
const SPAN = String.raw`약?\s*(?:\d+\s*분\s*)?\d+\s*초|약?\s*\d+\s*분`;
const TIME_BEHIND = new RegExp(String.raw`^(.*?\S)\s*[-–—|/·:]*\s*(?:[([]\s*(?:${CLOCK}|${SPAN})\s*[)\]]|\s${CLOCK})$`);
/** "[3. 고객 문제]", "[3 고객 문제]", with whatever follows it. */
const NUMBER_AND_TITLE = /^([[【]\s*(\d{1,3})(?:\s*[-.:)|–—](?!\d)\s*|\s+)([^\]】]{1,60})[\]】])\s*[-–—|:]*\s*(.*)$/;

/** A bracketed heading with the script right behind it stands on a line of its own. */
const lines = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .flatMap((line) => {
      const [, head, , inside, rest] = plain(line).match(NUMBER_AND_TITLE) ?? [];
      if (!rest || TIME.test(inside) || isTime(rest)) return [line];
      const [, time, said] = rest.match(new RegExp(String.raw`^([([]?(?:${CLOCK}|${SPAN})[)\]]?)\s+(\S.*)$`)) ?? [, "", rest];
      return [`${head} ${time}`.trim(), said!];
    });
const isTime = (s: string) => TIME.test(s.replace(/^[([]|[)\]]$/g, "").trim());
/** Without the signs of Markdown around it. */
const plain = (line: string) => line.trim().replace(/\*\*|__/g, "").replace(/^[#>\s]+|^[*_]+|[*_#\s]+$/g, "").replace(/^[*_]+/, "").trim();
const inBrackets = (line: string) => line.match(/^(?:\((.*)\)|\[(.*)\]|<(.*)>|【(.*)】)$/)?.slice(1).find((s) => s !== undefined);

/** "슬라이드 3: 고객 문제", "01 1번 슬라이드", "[3] 고객 문제", "p.3" */
function headingOf(whole: string): Heading | null {
  const both = whole.match(NUMBER_AND_TITLE);
  if (both && !TIME.test(`${both[2]} ${both[3]}`) && (!both[4] || isTime(both[4]))) return { num: Number(both[2]), title: both[3], sure: true };
  const line = whole.match(TIME_BEHIND)?.[1] ?? whole;
  const word = line.match(
    /^[[(<【]?\s*(?:\d{1,3}\s*[.)]?\s+)?(?:(?:슬라이드|slide|페이지|page|p\.)\s*#?(\d{1,3})(?:\s*번)?|(\d{1,3})\s*(?:번째|번|장|페이지|p)?\s*(?:슬라이드|slide|페이지|장표))(?![가-힣])\s*[\])>】]?\s*[-:：.)|–—]*\s*(.*)$/i,
  );
  if (word) return { num: Number(word[1] ?? word[2]), title: word[3] };
  const bracket = line.match(/^[[(【]\s*(\d{1,3})\s*[\])】]\s*[-:：.|–—]*\s*(.*)$/) ?? line.match(/^(\d{1,3})\s*번(?!째)\s*[-:：.)|–—]*\s*(.*)$/);
  return bracket && { num: Number(bracket[1]), title: bracket[2] };
}

const isTitle = (text: string) => text.length <= TITLE_MAX && !SENTENCE.test(text);

/** Is anything said between this heading and the next one? If not, its title is the script. */
function saysMore(all: string[], at: number, isHeading: (line: string) => boolean): boolean {
  for (let i = at + 1; i < all.length; i++) {
    const line = plain(all[i]);
    if (!line) continue;
    return !isHeading(line);
  }
  return false;
}

/** Numbered titles ("1. 고객 문제" over a paragraph), counted up from 1; a spoken list has sentences, or no text between. */
function numberedTitles(all: string[], pageCount: number): Map<number, number> {
  const found = new Map<number, number>();
  const pattern = /^(\d{1,3})\s*[.)]?\s+(\S.*)$|^(\d{1,3})\s*[.)]?$/;
  const is = (line: string) => pattern.test(line);
  all.forEach((raw, at) => {
    const m = plain(raw).match(pattern);
    if (m && isTitle(m[2] ?? "") && saysMore(all, at, is)) found.set(at, Number(m[1] ?? m[3]));
  });
  const nums = [...found.values()];
  const counts = nums.length >= Math.min(2, pageCount) && nums.every((n, i) => n >= 1 && n <= pageCount && (i === 0 || n > nums[i - 1]));
  return counts ? found : new Map();
}

/** Titles with a time behind them ("표지 0:20"): one could be said ("점심 12:30"), several are headings. */
function timedTitles(all: string[]): Map<number, number | "title"> {
  const found = new Map<number, number | "title">();
  all.forEach((raw, at) => {
    const title = plain(raw).match(TIME_BEHIND)?.[1];
    if (!title || !isTitle(title)) return;
    const num = title.match(/^(\d{1,3})\s*[.)]?\s+\S/)?.[1];
    found.set(at, num ? Number(num) : "title");
  });
  const spoken = [...found.keys()].filter((at) => saysMore(all, at, (l) => TIME_BEHIND.test(l)));
  return spoken.length >= 2 ? found : new Map();
}

/** Per line that isn't script: the slide it names, "title" for a heading without a number, or null. */
function readExtras(text: string, pageCount: number): Map<number, number | "title" | null> {
  const all = lines(text);
  const numbered = numberedTitles(all, pageCount);
  const timed = timedTitles(all);
  // Headings alone, with nothing under any of them, are all the script there is.
  const spoken = all.some((l) => plain(l) && !headingOf(plain(l)));
  const out = new Map<number, number | "title" | null>();
  all.forEach((raw, at) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const line = plain(trimmed);
    const heading = headingOf(line);
    const inside = inBrackets(line);
    if (RULE.test(trimmed)) out.set(at, null);
    else if (heading && (!heading.title || (heading.sure && spoken) || (isTitle(heading.title) && saysMore(all, at, (l) => headingOf(l) !== null)))) out.set(at, heading.num);
    else if (numbered.has(at)) out.set(at, numbered.get(at)!);
    else if (timed.has(at)) out.set(at, timed.get(at)!);
    else if (/^#{1,6}\s*\S/.test(trimmed) && !SENTENCE.test(line)) out.set(at, "title");
    else if (inside !== undefined && !SENTENCE.test(inside)) out.set(at, null);
    else if (LABEL.test(line) || EMPTY_LABEL.test(line) || (line && TIME.test(line))) out.set(at, null);
  });
  return out;
}

/** The lines to ask about: those that would end up in the script. Slide numbers alone are taken off without asking, as ever. */
export function findExtraLines(text: string, slideTexts: string[], first?: number, last?: number): ExtraLine[] {
  const extras = readExtras(text, slideTexts.length);
  if (extras.size === 0) return [];
  const kept = new Set(splitWholeScript(lines(text).join("\n"), slideTexts, first, last).slides.flatMap((s) => s.split("\n")).map((l) => l.trim()).filter(Boolean));
  const all = lines(text);
  return [...extras.keys()]
    .map((at) => ({ at, text: all[at].trim() }))
    .filter((line) => [...kept].some((k) => line.text.endsWith(k)));
}

/** Divides the script without these lines; the slide numbers in them still say where each part goes. */
export function splitWithout(text: string, out: number[], slideTexts: string[], first = 0, last = slideTexts.length - 1): SplitResult {
  const extras = readExtras(text, slideTexts.length);
  const titles = out.filter((at) => extras.get(at) === "title");
  const numbered = out.some((at) => typeof extras.get(at) === "number");
  // A heading per slide: they count the slides themselves.
  const inOrder = !numbered && titles.length === last - first + 1;
  const without = (mark: (at: number) => string) =>
    lines(text)
      .map((line, at) => (out.includes(at) ? mark(at) : line))
      .join("\n");
  const byNumber = splitWholeScript(
    without((at) => {
      const num = extras.get(at);
      if (typeof num === "number") return `[${num}]`;
      return inOrder && num === "title" ? `[${titles.indexOf(at) + 1}]` : "";
    }),
    slideTexts,
    first,
    last,
  );
  if (byNumber.method === "markers") return byNumber;
  if (!numbered) return splitWholeScript(without(() => ""), slideTexts, first, last); // an empty line is a likely place for the next slide
  const sections: Section[] = [];
  let before = "";
  lines(text).forEach((line, at) => {
    const num = extras.get(at);
    if (out.includes(at) && typeof num === "number") sections.push({ num: num - first, title: plain(line), text: sections.length ? "" : before });
    else if (out.includes(at)) return;
    else if (sections.length) sections[sections.length - 1].text += `${line}\n`;
    else before += `${line}\n`;
  });
  const part = placeSections(sections, slideTexts.slice(first, last + 1));
  return { ...part, slides: slideTexts.map((_, i) => part.slides[i - first] ?? "") };
}

import { describe, expect, it } from "vitest";
import { fromRuns, replaceInMarks, sliceMarks, stylesAt, toRuns, type Mark } from "./marks";
import { segmentStarts, splitScript } from "./scriptSegments";

const text = "저희는 이력서를 3분 만에 만들어 드립니다.";
const marks: Mark[] = [
  { from: 4, to: 8, style: "underline" },
  { from: 6, to: 14, style: "bold" },
];

describe("marks", () => {
  it("cuts the text where its look changes and puts it back together", () => {
    const runs = toRuns(text, marks);
    expect(runs.map((r) => r.text).join("")).toBe(text);
    expect(runs.map((r) => r.styles)).toEqual([[], ["underline"], ["bold", "underline"], ["bold"], []]);
    expect(fromRuns(runs)).toEqual([marks[1], marks[0]]);
  });

  it("leaves plain and empty text alone", () => {
    expect(toRuns("그대로", [])).toEqual([{ text: "그대로", styles: [] }]);
    expect(toRuns("", [])).toEqual([]);
    expect(fromRuns([{ text: "", styles: ["bold"] }])).toEqual([]);
  });

  it("joins touching ranges of the same style only", () => {
    expect(
      fromRuns([
        { text: "가", styles: ["bold"] },
        { text: "나", styles: ["bold", "italic"] },
        { text: "다", styles: [] },
        { text: "라", styles: ["bold"] },
      ]),
    ).toEqual([
      { from: 0, to: 2, style: "bold" },
      { from: 3, to: 4, style: "bold" },
      { from: 1, to: 2, style: "italic" },
    ]);
  });

  it("the end of a range is not part of it", () => {
    expect(stylesAt(marks, 13)).toEqual(["bold"]);
    expect(stylesAt(marks, 14)).toEqual([]);
  });

  it("ignores marks past the end of the text", () => {
    expect(toRuns("가나", [{ from: 1, to: 9, style: "bold" }])).toEqual([
      { text: "가", styles: [] },
      { text: "나", styles: ["bold"] },
    ]);
  });
});

describe("a replaced sentence", () => {
  const all: Mark[] = [
    { from: 0, to: 2, style: "bold" },
    { from: 4, to: 7, style: "italic" },
    { from: 10, to: 12, style: "underline" },
  ];
  it("loses its own marks; the others stay on their words", () => {
    expect(replaceInMarks(all, 3, 6, 9)).toEqual([
      { from: 0, to: 2, style: "bold" },
      { from: 13, to: 15, style: "underline" },
    ]);
  });
  it("keeps what sticks out on either side", () => {
    expect(replaceInMarks([{ from: 0, to: 10, style: "bold" }], 3, 4, 1)).toEqual([
      { from: 0, to: 3, style: "bold" },
      { from: 4, to: 7, style: "bold" },
    ]);
  });
});

describe("marks per phrase", () => {
  it("finds each phrase in the script, repeated ones too", () => {
    const script = "  네. 네.\n\n다음입니다. 네.";
    const starts = segmentStarts(script);
    expect(starts).toEqual([2, 5, 9, 16]);
    splitScript(script).forEach((s, i) => expect(script.startsWith(s, starts[i])).toBe(true));
  });
  it("counts from the phrase's start", () => {
    expect(sliceMarks([{ from: 3, to: 8, style: "bold" }], 5, 12)).toEqual([{ from: 0, to: 3, style: "bold" }]);
    expect(sliceMarks([{ from: 3, to: 5, style: "bold" }], 5, 12)).toEqual([]);
  });
});

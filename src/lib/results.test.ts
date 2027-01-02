import { describe, expect, it } from "vitest";
import { compareSpoken } from "./refine";
import { overallPace, runResults, stayedSlides, type SlideResult } from "./results";

const slides = [
  "안녕하세요. 저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 있습니다. 지금부터 소개하겠습니다.",
  "학교에서 하루에 버려지는 종이컵이 정말 많습니다. 텀블러를 들고 다니기는 번거롭습니다. 그래서 필요할 때만 빌리는 방법을 생각했습니다.",
  "빌리는 방법은 간단합니다. 앱에서 가까운 대여함을 찾으면 됩니다.",
];
const run = (texts: (string | null)[], over = {}) => ({
  slideMs: texts.map((t) => (t === null ? 0 : 20_000)),
  transcripts: texts.flatMap((text, slide) => (text === null ? [] : [{ slide, text }])),
  ...over,
});
const asWritten = slides.map((s) => s.replace(/\./g, ""));
/** What one sentence said as `spoken` comes out as. */
const one = (sentence: string, spoken: string) => runResults([sentence], run([spoken])).slides[0].findings;
const kinds = (r: ReturnType<typeof runResults>) => r.slides.map((s) => s.findings.map((f) => f.kind));

describe("results: sentences to fix (T14)", () => {
  it("tells a skipped sentence from one said in other words, and leaves out an unpracticed slide", () => {
    const r = runResults(
      slides,
      run([
        "안녕하세요 저희는 학교 안에서 텀블러를 대여해 주는 서비스를 준비했어요 지금부터 소개하겠습니다",
        "학교에서 하루에 버려지는 종이컵이 정말 많습니다 그래서 필요할 때만 빌리는 방법을 생각했습니다",
        null,
      ]),
    );
    expect(r.slides.map((s) => s.findings)).toEqual([
      [
        {
          kind: "different",
          sentence: "저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 있습니다.",
          spoken: "저희는 학교 안에서 텀블러를 대여해 주는 서비스를 준비했어요",
        },
      ],
      [{ kind: "missed", sentence: "텀블러를 들고 다니기는 번거롭습니다." }],
    ]);
  });

  it("finds nothing when all was said, recognition slips and changed endings included", () => {
    expect(kinds(runResults(slides, run([asWritten[0], asWritten[1].replace("종이컵이", "종이 컵이").replace("번거롭습니다", "번거로운데요"), asWritten[2]])))).toEqual([[], [], []]);
    expect(one("먼저 화면에 보이는 두 서류의 차이가 느껴지시나요?", "먼저 화면에 보이는 처리의 사이가 느껴지시나요")).toEqual([]);
    expect(one("매일 쓰는 물건인데도 관리하기가 번거롭고 어렵습니다.", "음 매일 쓰는 물건인데도 관리하기가 번거롭고 어려웠는데요 그래서")).toEqual([]);
  });

  it("marks the words added to a sentence, inside it and after it", () => {
    expect(one("하루에 버려지는 종이컵이 정말 많습니다.", "하루에 버려지는 종이 컵이 저희가 직접 세어 봤는데 생각했던 것보다도 정말 많습니다")).toMatchObject([
      {
        kind: "longer",
        parts: [
          { text: "하루에 버려지는 종이컵이", mark: false },
          { text: "저희가 직접 세어 봤는데 생각했던 것보다도", mark: true },
          { text: "정말 많습니다.", mark: false },
        ],
      },
    ]);
    const r = runResults(slides, run([null, null, "빌리는 방법은 간단합니다 어려운 가입 절차 같은 것도 전혀 없고요 앱에서 가까운 대여함을 찾으면 됩니다"]));
    expect(kinds(r)).toEqual([["longer"]]);
  });

  it("finds words added anywhere: a long aside, at either end of the slide, to a short or a long sentence", () => {
    const [a, , b] = asWritten;
    const at = (first: string, last: string) => runResults([slides[0], slides[2]], run([first, last])).slides.map((s) => s.findings.map((f) => f.kind).join());
    const aside = "조금 떨리지만 끝까지 잘 들어 주시면 정말 감사하겠습니다";
    expect(at(a.replace("빌려주는", "저희가 직접 써 보니까 너무 좋아서 다른 학생들도 꼭 쓰면 좋겠다고 생각했던 그 텀블러를 누구나 쉽게 빌려주는"), b)).toEqual(["longer", ""]);
    expect(at(`${a} ${aside}`, b)).toEqual(["longer", ""]);
    expect(at(a, `${aside} ${b}`)).toEqual(["", "longer"]);
    expect(at(a, b.replace("간단합니다", "정말 생각보다 훨씬 간단합니다"))).toEqual(["", "longer"]);
    // The next slide's first sentence, said before the change, is not an addition to this one.
    expect(at(`${a} 빌리는 방법은 간단합니다`, b)).toEqual(["", ""]);
  });

  it("marks words said twice or started again, unless the script has them twice", () => {
    expect(one("저희는 텀블러를 빌려주는 서비스를 만들고 있습니다.", "저희는 텀블 텀블러를 빌려주는 서비스를 만들고 있습니다")).toMatchObject([
      { kind: "tangled", parts: [{ mark: false }, { text: "텀블 텀블러를", mark: true }, { mark: false }] },
    ]);
    const sentence = "저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 있습니다.";
    for (const said of [
      "저희는 캠퍼스에서 텀블러를 어 텀블러를 빌려주는 서비스를 만들고 있습니다",
      "저희는 캠퍼스에서 텀블러가 텀블러를 빌려주는 서비스를 만들고 있습니다",
      "저희는 캠퍼스에 저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 있습니다",
      "저희는 캠퍼스에서 텀 텀블러를 빌려주는 서비스를 만들고 있습니다",
      "저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 저희는 캠퍼스에서 텀블러를 빌려주는 서비스를 만들고 있습니다",
    ])
      expect(one(sentence, said).map((f) => f.kind), said).toEqual(["tangled"]);
    expect(one("하나하나 직접 확인했습니다.", "하나 하나 직접 확인했습니다")).toEqual([]);
  });

  it("two of three skipped are two left out", () => {
    expect(kinds(runResults(slides, run([null, "학교에서 하루에 버려지는 종이컵이 정말 많습니다", null])))).toEqual([["missed", "missed"]]);
  });

  it("wholly other words in a sentence's place are a different sentence, not one left out", () => {
    const r = runResults(slides, run([null, null, "빌리는 방법은 간단합니다 휴대폰 지도에 뜨는 제일 가까운 곳으로 가세요"]));
    expect(r.slides[0].findings).toEqual([
      { kind: "different", sentence: "앱에서 가까운 대여함을 찾으면 됩니다.", spoken: "휴대폰 지도에 뜨는 제일 가까운 곳으로 가세요" },
    ]);
  });

  it("a sentence said later, on coming back, counts as said", () => {
    const r = runResults(slides, {
      slideMs: [0, 0, 20_000],
      transcripts: [
        { slide: 2, text: "앱에서 가까운 대여함을 찾으면 됩니다" },
        { slide: 2, text: "빌리는 방법은 간단합니다" },
      ],
    });
    expect(kinds(r)).toEqual([[]]);
  });

  it("a skipped sentence doesn't take the words of a similar next one", () => {
    const script = "저희 서비스는 학생이 쓰기 쉽습니다. 저희 서비스는 관리자가 쓰기 쉽습니다.";
    const c = compareSpoken(script, "저희 서비스는 관리자가 쓰기 쉽습니다");
    expect(c.pairs.map((p) => p.spoken)).toEqual([null, "저희 서비스는 관리자가 쓰기 쉽습니다"]);
  });

  it("a slide with nothing heard is told apart; one passed by is not", () => {
    const r = runResults(slides, { slideMs: [20_000, 15_000, 900], transcripts: [{ slide: 0, text: asWritten[0] }] });
    expect(r.slides.map((s) => s.silent)).toEqual([false, true, false]);
    expect(kinds(r)).toEqual([[], [], []]);
  });

  it("says nothing about sentences without following", () => {
    const r = runResults(slides, { slideMs: [20_000, 20_000, 20_000] });
    expect(r.tracked).toBe(false);
    expect(r.slides.every((s) => !s.silent && s.findings.length === 0)).toBe(true);
  });
});

describe("results: exact words", () => {
  const script = "먼저 성과입니다. 목표의 두 배를 넘겼습니다. 광고 효율도 좋았습니다.";
  const both = (exact: string, quick: string) =>
    runResults([script], { slideMs: [20_000], transcripts: [{ slide: 0, text: quick }], exact: [{ slide: 0, text: exact }] }).slides[0].findings;

  it("go before the quick recognizer's, which still shows the stumbles", () => {
    const f = both("먼저 성과입니다. 목표의 두 배를 넘겼습니다. 광고 효율도 좋았습니다.", "먼저 성건데요 목표의 목표의 두 배를 넘겼습니다 광고 효율도 좋았습니다");
    expect(f.map((x) => [x.kind, x.sentence])).toEqual([["tangled", "목표의 두 배를 넘겼습니다."]]);
  });
  it("keep a short first word with its own sentence", () => {
    const deck = ["먼저 성과를 말씀드리겠습니다. 네, 안녕하세요 여러분 반갑습니다."];
    const text = "먼저 성과를 말씀드리겠습니다. 네. 안녕하세요 여러분 오늘 이렇게 와 주셔서 정말로 반갑습니다.";
    expect(runResults(deck, { slideMs: [9000], exact: [{ slide: 0, text }] }).slides[0].findings[0]).toMatchObject({ spoken: text.slice(text.indexOf("네.")) });
  });
  it("end a sentence at its full stop: the next one doesn't get its last word", () => {
    const f = both("먼저 성과입니다. 목표의 두 배를 넘길 수 있었습니다. 그리고 여러분이 도와주신 덕분에 광고 효율도 좋았습니다.", "");
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kind: "longer", sentence: "광고 효율도 좋았습니다.", spoken: "그리고 여러분이 도와주신 덕분에 광고 효율도 좋았습니다." });
  });
});

describe("results: pace", () => {
  const deck = ["가".repeat(100), "나".repeat(100), "다".repeat(200)];
  const paces = (slideMs: number[], over = {}) => runResults(deck, { slideMs, ...over }).slides.map((s) => s.pace);
  it("is told against what is easy to listen to, not against the target or the other slides", () => {
    for (const p of paces([20_000, 20_000, 40_000], { targetSec: 40 })) expect(Math.abs(p!)).toBeLessThan(0.3);
    // Fast from beginning to end is fast, on one slide too.
    for (const p of paces([14_000, 14_000, 28_000])) expect(p).toBeGreaterThan(1);
    expect(paces([14_000, 0, 0])[0]).toBeGreaterThan(1);
    expect(paces([20_000, 40_000, 40_000])[1]).toBeLessThan(-1);
  });
  it("counts silence, but not words added or left out", () => {
    const aside = "저희가 직접 세어 봤는데 생각했던 것보다도 훨씬 많아서 정말 깜짝 놀랐고 그래서 이 일을 시작하게 되었습니다 여러분도 한번 생각해 보시면 좋겠습니다";
    const said = [asWritten[1], asWritten[1].replace("정말 많습니다", `정말 많습니다 ${aside}`), "학교에서 하루에 버려지는 종이컵이 정말 많습니다"];
    const at = (slideMs: number[]) =>
      runResults(said.map(() => slides[1]), { slideMs, transcripts: said.map((text, slide) => ({ slide, text })) }).slides.map((s) => s.pace!);
    const ms = said.map((t) => t.replace(/ /g, "").length * 200);
    for (const p of at(ms)) expect(Math.abs(p)).toBeLessThan(1);
    expect(at([ms[0] + 10_000, ms[1], ms[2]])[0]).toBeLessThan(-1);
  });
  it("is not told where nothing was heard or the slide was only passed by", () => {
    expect(paces([20_000, 2_000, 40_000], { transcripts: [{ slide: 0, text: deck[0] }] }).slice(1)).toEqual([null, null]);
  });
});

describe("results: the whole talk at a glance", () => {
  const slide = (n: number, ms: number, pace: number | null): SlideResult => ({ slide: n, ms, pace, silent: false, findings: [] });

  it("lets a long slide count for more than a short one", () => {
    expect(overallPace([slide(0, 30_000, 0), slide(1, 10_000, 4)])).toBe(1);
  });

  it("knows no pace when nothing was heard, and leaves out slides only passed by", () => {
    expect(overallPace([slide(0, 20_000, null)])).toBeNull();
    expect(stayedSlides([slide(0, 20_000, null), slide(1, 800, null)]).map((s) => s.slide)).toEqual([0]);
  });
});

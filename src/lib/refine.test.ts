import { describe, expect, it } from "vitest";
import { compareSpoken, replaceSentence, resemblance, settledWordings, spokenOnSlide } from "./refine";

describe("refine: pairing script sentences with what was said", () => {
  it("pairs each sentence with its spoken wording, in order", () => {
    const script = "안녕하세요. 경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있는 서비스를 소개합니다. 지금부터 시작하겠습니다.";
    const spoken = "안녕하세요 경험을 몇 줄만 메모하면 이력서를 만들어 주는 서비스를 소개해 드릴게요 지금부터 시작할게요";
    const c = compareSpoken(script, spoken);
    expect(c.mode).toBe("sentences");
    expect(c.pairs.map((p) => p.spoken)).toEqual([
      "안녕하세요",
      "경험을 몇 줄만 메모하면 이력서를 만들어 주는 서비스를 소개해 드릴게요",
      "지금부터 시작할게요",
    ]);
    expect(c.pairs[0].same).toBe(true);
    expect(c.pairs[1].same).toBe(false);
  });

  it("skips an ad-lib between sentences", () => {
    const script = "화면에 보이는 두 서류를 비교해 보세요. 한국 자기소개서는 길게 풀어냅니다.";
    const spoken = "화면에 보이는 두 서류를 비교해 보세요 아 잠깐 이거 잘 보이시죠 한국 자기소개서는 길게 풀어냅니다";
    const c = compareSpoken(script, spoken);
    expect(c.pairs[1].spoken).toBe("한국 자기소개서는 길게 풀어냅니다");
    expect(c.pairs[1].same).toBe(true);
  });

  it("leaves an unsaid sentence unpaired", () => {
    const script = "첫 번째 문장입니다. 이 문장은 건너뛰었습니다. 마지막으로 정리하겠습니다.";
    const spoken = "첫 번째 문장입니다 마지막으로 정리하겠습니다";
    const c = compareSpoken(script, spoken);
    expect(c.pairs[1].spoken).toBeNull();
    expect(c.pairs[2].spoken).toBe("마지막으로 정리하겠습니다");
    expect(c.mode).toBe("sentences");
  });

  it("falls back to the whole slide when the speech doesn't line up", () => {
    const c = compareSpoken("시장 규모는 삼조 원입니다. 경쟁사는 세 곳입니다.", "오늘 날씨가 정말 좋네요 여러분");
    expect(c.mode).toBe("slide");
    expect(c.spoken).toBe("오늘 날씨가 정말 좋네요 여러분");
  });

  it("works for English word order too", () => {
    const c = compareSpoken("Today I will show our product. It saves time.", "today I'm going to show you our product it saves a lot of time");
    expect(c.mode).toBe("sentences");
    expect(c.pairs[1].spoken).toBe("it saves a lot of time");
  });

  it("joins a slide's visits in order", () => {
    expect(
      spokenOnSlide(
        [
          { slide: 0, text: "처음 " },
          { slide: 1, text: "다른 장" },
          { slide: 0, text: "다시 와서" },
        ],
        0,
      ),
    ).toBe("처음 다시 와서");
  });

  it("resemblance is 1 for the same words, lower with extra words", () => {
    expect(resemblance("소개합니다", "소개 합니다!")).toBe(1);
    expect(resemblance("소개합니다", "소개합니다 그리고 다음")).toBeLessThan(0.8);
  });
});

describe("refine: adopting one sentence", () => {
  it("changes only that sentence and keeps the closing punctuation", () => {
    const text = "안녕하세요.\n서비스를 소개합니다. 시작하겠습니다.";
    expect(replaceSentence(text, "서비스를 소개합니다.", "서비스를 소개해 드릴게요")).toBe(
      "안녕하세요.\n서비스를 소개해 드릴게요. 시작하겠습니다.",
    );
  });

  it("keeps punctuation the presenter typed", () => {
    expect(replaceSentence("느껴지시나요?", "느껴지시나요?", "보이시나요?")).toBe("보이시나요?");
  });

  it("returns null when the sentence was already changed", () => {
    expect(replaceSentence("새 문장입니다.", "옛 문장입니다.", "x")).toBeNull();
  });
});

describe("refine: settled wording suggestions (T4-1)", () => {
  const script = ["경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다. 지금부터 시작하겠습니다."];
  const run = (text: string) => ({ transcripts: [{ slide: 0, text }] });

  it("suggests a wording said alike in 2 of the last 3 runs", () => {
    const runs = [
      run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요 지금부터 시작하겠습니다"),
      run("경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다 지금부터 시작하겠습니다"),
      run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요 지금부터 시작하겠습니다"),
    ];
    const s = settledWordings(script, runs);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({
      slide: 0,
      sentence: "경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다.",
      wording: "경험을 몇 줄만 메모하면 이력서를 만들어 드려요",
      count: 2,
      outOf: 3,
    });
  });

  it("ignores a sentence said differently only once (e.g. a recognition slip)", () => {
    const runs = [
      run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요 지금부터 시작할게요"),
      run("경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다 지금부터 시작하겠습니다"),
      run("경험을 몇 줄 결제 외모하는 방법으로 이력서를 받을 수 있습니다 지금부터 시작하겠습니다"),
    ];
    expect(settledWordings(script, runs)).toEqual([]);
  });

  it("needs at least two runs on the slide", () => {
    expect(settledWordings(script, [run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요")])).toEqual([]);
  });

  it("does not suggest a wording the presenter dismissed again", () => {
    const runs = [
      run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요 지금부터 시작하겠습니다"),
      run("경험을 몇 줄만 메모하면 이력서를 만들어 드려요 지금부터 시작하겠습니다"),
    ];
    const dismissed = [
      { slide: 0, sentence: "경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다.", wording: "경험을 몇 줄만 메모하면 이력서를 만들어 드려요" },
    ];
    expect(settledWordings(script, runs, dismissed)).toEqual([]);
  });
});

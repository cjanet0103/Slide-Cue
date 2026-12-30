import { describe, expect, it } from "vitest";
import { compareSpoken, cutSentence, placeOfCut, replaceSentence, spokenOnSlide } from "./refine";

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

describe("refine: taking a sentence out of the script", () => {
  const left = (text: string, sentence: string) => {
    const c = cutSentence(text, sentence)!;
    return c.before + c.after;
  };

  it("leaves no empty line or double space behind", () => {
    expect(left("하나.\n둘.\n셋.", "둘.")).toBe("하나.\n셋.");
    expect(left("하나. 둘. 셋.", "하나.")).toBe("둘. 셋.");
    expect(left("하나.\n둘.\n\n셋.", "둘.")).toBe("하나.\n\n셋.");
    expect(left("하나.\n둘.", "둘.")).toBe("하나.");
    expect(left("하나.", "하나.")).toBe("");
  });

  it("puts sentences back in their order, whichever comes back first", () => {
    const order = ["하나.", "둘.", "셋.", "넷."];
    const text = order.join("\n");
    const orders = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [1, 2, 3], [3, 0, 1], [0, 1, 2, 3], [2, 0, 3, 1]];
    for (const out of orders)
      for (const back of [out, [...out].reverse()]) {
        let now = text;
        const cuts = new Map(out.map((i) => {
          const c = cutSentence(now, order[i])!;
          now = c.before + c.after;
          return [i, c] as const;
        }));
        for (const i of back) {
          const { at, insert } = placeOfCut(now, cuts.get(i)!, order)!;
          now = now.slice(0, at) + insert + now.slice(at);
        }
        expect(now).toBe(text);
      }
    expect(placeOfCut("전혀 다른 대본", cutSentence(text, "둘.")!, order)).toBeNull();
  });

  it("returns null when the sentence is gone", () => {
    expect(cutSentence("새 문장입니다.", "옛 문장입니다.")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { createFollower, follow, moveTo, resumeIn, type Follower } from "./follow";

/** Says it word by word, as the recognizer hands it over, and returns where the highlight was after each word. */
function say(f: Follower, text: string, before = ""): { f: Follower; spoken: string; path: number[] } {
  let spoken = before;
  const path: number[] = [];
  for (const word of text.split(" ")) {
    spoken = spoken ? `${spoken} ${word}` : word;
    f = follow(f, spoken);
    path.push(f.index);
  }
  return { f, spoken, path };
}
const ko = (segments: string[], opening: string[] = []) => createFollower(segments, opening, "ko");
const shown = (f: Follower) => f.script.segments[f.index].slice(0, f.at + 1);

const KO = [
  "안녕하세요, 오늘 발표를 맡은 김예찬입니다.",
  "여러분, 발표하다가 대본에서 어디까지 읽었는지 놓쳐본 적 있으신가요?",
  "저도 그랬습니다.",
  "고개를 들었다가 다시 내리면, 줄을 찾느라 몇 초씩 멈추게 되죠.",
];
/** Three sentences built alike: a few letters alone say little about which one it is. */
const ALIKE = ["예약 기능은 시간을 줄여 줍니다.", "알림 기능은 실수를 줄여 줍니다.", "통계 기능은 고민을 줄여 줍니다."];

describe("reading the script", () => {
  it("goes phrase by phrase, each as soon as the one before is over", () => {
    const { path, f } = say(ko(KO), KO.join(" "));
    expect(path).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
    expect(f.slideDone).toBe(true);
  });
  it("shows the word being said, never further", () => {
    let f = ko([KO[1]]);
    for (const said of ["여러분", "여러분 발표하다가", "여러분 발표하다가 대본에서"]) {
      f = follow(f, said);
      expect(shown(f).replace(/[,.]/g, "")).toBe(said);
    }
  });
  it("doesn't jump to a later sentence that is built alike", () => {
    expect(say(ko(ALIKE), ALIKE.join(" ")).path).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2].slice(0, 15));
  });
  it("isn't moved by a guess that is rewritten a moment later", () => {
    let f = follow(ko(ALIKE), "예약 기능은");
    f = follow(f, "예약 기능은 고민을 줄");
    expect(f.index).toBe(0);
    f = follow(f, "예약 기능은 시간을 줄여");
    expect([f.index, shown(f)]).toEqual([0, "예약 기능은 시간을 줄여"]);
  });
  it("follows through misheard words", () => {
    const { path } = say(ko(KO), "안녕아세요 오는 발펴를 마튼 김예잔입니다 여러본 발표하다가");
    expect(path.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(path.slice(4)).toEqual([1, 1, 1]);
  });
  it("English", () => {
    const EN = ["Good morning, everyone.", "Today I want to show you how presenters lose their place.", "Our tool highlights the phrase you are saying right now."];
    const { path } = say(createFollower(EN, [], "en"), "good morning everyone today i want to show you how presenters lose their place our tool highlights");
    expect(path).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
  });
});

describe("a sentence ended in other words is over all the same", () => {
  const over = (line: string, said: string) => say(ko([line, "다음은 다른 이야기입니다."]), said).f.index === 1;
  it.each([
    ["화면에 보이는 두 서류를 비교해 보세요.", "화면에 보이는 두 서류를 비교해 보겠습니다"],
    ["화면에 보이는 두 서류를 비교해 보세요.", "화면에 보이는 두 서류를 비교해 보도록 할게요"],
    ["앞으로의 계획을 말씀드리겠습니다.", "앞으로의 계획을 말씀드릴게요"],
    ["그래서 오래 쓰는 방법을 고민하게 되었습니다.", "그래서 오래 쓰는 방법을 고민하게 되었고요 그게"],
    ["먼저 지금까지의 성과입니다.", "먼저 지금까지의 성과인데요"],
    ["이 부분은 꼭 확인해 보시기 바랍니다.", "이 부분은 꼭 확인해 보세요 그럼"],
    ["오늘 결과를 정리합니다.", "오늘 결과를 정리해 볼게요"],
  ])("%s ← %s", (line, said) => expect(over(line, said)).toBe(true));

  it("but not when the speaker stops, or says something else, before the last words", () => {
    const line = "여러 문단에 걸쳐 경험을 풀어낼 수 있습니다.";
    expect(over(line, "여러 문단에 걸쳐 경험을")).toBe(false);
    expect(over(line, "여러 문단에 걸쳐 그러니까 말이죠")).toBe(false);
  });
});

describe("off the script", () => {
  it("waits beside an ad-lib and goes on after it", () => {
    const a = say(ko(KO), "안녕하세요 오늘 아 잠깐만요 물 한 모금만 마실게요 죄송합니다");
    expect(new Set(a.path)).toEqual(new Set([0]));
    expect(shown(a.f)).toBe("안녕하세요, 오늘");
    expect(shown(say(a.f, "발표를", a.spoken).f)).toBe("안녕하세요, 오늘 발표를");
  });
  it("doesn't take an ad-lib for a phrase it resembles a little", () => {
    const segs = ["집중력이 얼마나 떨어지는지는 잘 모릅니다.", "저희는 이 점이 궁금했습니다.", "그래서 직접 조사해 보기로 했습니다."];
    expect(say(ko(segs), "집중력이 얼마나 떨어지는지는 잘 모릅니다 아 이건 조금 이따가 다시 얘기할게요").f.index).toBe(1);
  });
  it("stays on numbers, filler words and silence", () => {
    const segs = ["매출은 삼백억입니다.", "2024년에 300명이 썼습니다.", "그리고 가격입니다."];
    expect(say(ko(segs), "음 그리고 300 2024").f.index).toBe(0);
    expect(follow(ko(segs), "").index).toBe(0);
  });
  it("words left over from the slide before don't count", () => {
    for (const left of ["니다", "하겠습니다", "도록 하겠습니다"]) expect(follow(ko(KO), left).index).toBe(0);
  });
});

describe("skipping and going back", () => {
  it("finds the sentence when one is left out", () => {
    const { path } = say(ko(KO), "안녕하세요 오늘 발표를 맡은 김예찬입니다 고개를 들었다가 다시");
    expect(path.at(-1)).toBe(3);
  });
  it("goes back when an earlier sentence is said again", () => {
    const a = say(ko(KO), KO.slice(0, 3).join(" "));
    expect(a.f.index).toBe(3);
    const b = say(a.f, "여러분 발표하다가 대본에서 어디까지", a.spoken);
    expect([b.f.index, shown(b.f)]).toEqual([1, "여러분, 발표하다가 대본에서 어디까지"]);
  });
  it("also among sentences built alike, after an ad-lib", () => {
    const a = say(ko(ALIKE), "예약 기능은 시간을 줄여 줍니다 알림 기능은 실수를 줄여 줍니다 아 잠깐만요 물 한 모금만 마실게요");
    expect(a.f.index).toBe(2);
    expect(say(a.f, "예약 기능은 시간을 줄여", a.spoken).f.index).toBe(0);
  });
  it("doesn't go back because of a word both sentences share", () => {
    const segs = ["그다음에는 큰 물병을 샀습니다.", "물병은 무거워서 집에 두고 다녔습니다."];
    const { path } = say(ko(segs), "그다음에는 큰 물병을 샀습니다 잠시만요 물병은 무거워서 집에 두고");
    expect(path.slice(4)).toEqual([1, 1, 1, 1, 1]);
  });
  it("keeps to the current copy of a repeated line", () => {
    expect(say(ko(["다시 한번 감사드립니다.", "계획을 말씀드리겠습니다.", "다시 한번 감사드립니다."]), "다시 한번").f.index).toBe(0);
  });
  it("a click counts from then on", () => {
    const a = say(ko(KO), "안녕하세요 오늘 발표를 맡은 김예찬입니다 여러분 발표하다가");
    const clicked = moveTo(a.f, 3, a.spoken.length);
    expect(follow(clicked, a.spoken).index).toBe(3);
    expect(say(clicked, "고개를 들었다가", a.spoken).f.index).toBe(3);
  });
});

describe("turning the slide", () => {
  const THIS = ["먼저 지금까지의 성과입니다.", "바자회 행사에서 12명의 봉사자가 함께해 주셨습니다.", "모금 결과도 TOTAL 120%로 가능성을 확인했습니다."];
  const NEXT = ["저희가 주목한 문제는 아주 일상적인 불편함입니다.", "매일 쓰는 물건인데도 쓸 때마다 번거롭습니다."];
  const atLast = () => moveTo(ko(THIS, NEXT), 2, 0);

  it("is due once the last sentence is over, not before", () => {
    expect(say(atLast(), "모금 결과도 TOTAL 120%로 가능성을").f.slideDone).toBe(false);
    expect(say(atLast(), "모금 결과도 TOTAL 120%로 가능성을 확인했습니다").f.slideDone).toBe(true);
    expect(say(atLast(), "모금 결과도 TOTAL 120%로 가능성을 확인했는데요 그래서").f.slideDone).toBe(true);
  });
  it.each(["끝입니다.", "300명입니다.", "그렇습니다."])("also after a short last sentence that says little: %s", (last) => {
    expect(say(ko([THIS[0], last], NEXT), `${THIS[0]} ${last}`).f.slideDone).toBe(true);
    expect(say(ko([THIS[0], last], NEXT), THIS[0]).f.slideDone).toBe(false);
  });
  it("doesn't wait for a line without letters", () => {
    expect(say(ko([THIS[0], "---"], NEXT), THIS[0]).f).toMatchObject({ slideDone: true, index: 0 });
    expect(say(ko(["---", THIS[0], "😊", THIS[1]], NEXT), `${THIS[0]} 바자회`).f.index).toBe(3);
    expect(ko(["---", THIS[0]]).index).toBe(1);
    expect(say(ko(["---"], NEXT), "저희가 주목한 문제는").f.next?.index).toBe(0);
  });
  it("is due when the next slide is being said, and says where it began", () => {
    const { f, spoken } = say(atLast(), "모금 결과도 좋았고요 저희가 주목한 문제는");
    expect(f.next?.index).toBe(0);
    expect(spoken.slice(f.next!.offset)).toMatch(/^저희가/);
  });
  it("also from the middle, but not for an ad-lib", () => {
    expect(say(moveTo(ko(THIS, NEXT), 1, 0), "저희가 주목한 문제는 아주 일상적인 불편함입니다").f.next?.index).toBe(0);
    expect(say(moveTo(ko(THIS, NEXT), 1, 0), "여기서 잠깐 말씀을 드리자면").f.next).toBe(null);
  });
  it("a slide without a script counts as finished", () => {
    expect(say(ko([], NEXT), "저희가 주목한 문제는").f.next?.index).toBe(0);
    expect(say(ko([], NEXT), "아 잠시만요").f.next).toBe(null);
  });
});

describe("meaning, when none of the words fit", () => {
  const segs = ["시간이 부족해서 늘 불편했습니다.", "그래서 자동으로 넘겨주는 기능을 만들었습니다."];
  const said = "시간이 부족해서 다음 장으로 알아서 바뀌는 걸 개발했죠";
  const begun = () => follow(ko(segs), "시간이 부족해서");
  it("moves at once when it is clear, on a second look when it is not, never on numbers", () => {
    expect(follow(begun(), said, [0.839, 0.872]).index).toBe(1);
    const once = follow(begun(), said, [0.855, 0.868]);
    expect(once.index).toBe(0);
    expect(follow(once, said, [0.855, 0.868]).index).toBe(1);
    expect(follow(ko(segs), "300", [0.8, 0.95]).index).toBe(0);
  });
  it("doesn't pull the highlight away from words that are in the script", () => {
    expect(follow(ko(segs), "시간이 부족해서 늘", [0.84, 0.9]).index).toBe(0);
  });
});

describe("after an edit", () => {
  it("goes on in the middle of an unchanged phrase", () => {
    const a = say(ko(KO), "안녕하세요 오늘 발표를 맡은 김예찬입니다 여러분 발표하다가 대본에서");
    const segs = ["새 문장입니다.", ...KO];
    const f = resumeIn(a.f, segs, [], 2, a.spoken.length);
    expect([f.index, shown(f)]).toEqual([2, "여러분, 발표하다가 대본에서"]);
    expect(shown(say(f, "어디까지 읽었는지", a.spoken).f)).toBe("여러분, 발표하다가 대본에서 어디까지 읽었는지");
  });
  it("starts an edited phrase anew", () => {
    const a = say(ko(KO), "안녕하세요 오늘");
    expect(resumeIn(a.f, ["반갑습니다.", ...KO.slice(1)], [], 0, a.spoken.length).at).toBe(-1);
  });
});

it("keeps up on a long slide", () => {
  const long = Array.from({ length: 12 }, (_, i) => `${KO[1]} ${KO[3]}`.replace("여러분", `${i}번 여러분`)).flatMap((t) => t.split(/(?<=\?) /));
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) follow(ko(long), long.join(" "));
  expect((performance.now() - t0) / 5).toBeLessThan(150);
});

describe("as it went wrong with a real microphone (2027-01-02)", () => {
  const NOW = ["지난달에는 가게 열 곳을 찾아가 보았습니다.", "사장님들은 전화를 받느라 요리를 자주 멈춰야 했습니다.", "주문을 한눈에 살펴볼 수 있어야 하기 때문입니다."];
  const AFTER = ["그런데 이렇게 바쁜 시간에, 과연 누가 전화를 받을까요?"];

  it("turns the slide when its last sentence was heard badly but the line under it is full", () => {
    expect(say(ko(["특히 낚시 도구가 많았습니다."], AFTER), "탹훼 도구가 많얬어위").f.slideDone).toBe(true);
    expect(say(ko(["지난여름 제주에 다녀온 이야기를 들려드리겠습니다."], AFTER), "제주에 이야기를 들려드릴게요").f.slideDone).toBe(true);
  });
  it("doesn't take the late end of the old slide for the start of the new one", () => {
    for (const late of ["때문데요", "기 때문인데요", "기 때인데요"]) expect(follow(ko(AFTER), late).at).toBe(-1);
    expect(follow(ko(["한계도 있습니다.", "참여한 사람이 많지 않았습니다."]), "습니다")).toMatchObject({ index: 0, at: -1 });
  });
  it("never passes over a sentence because of its meaning alone", () => {
    const spoken = "잠깐 물 한 잔만 마시고 계속할게요";
    const far = [0.85, 0.85, 0.95, 0.85];
    const once = follow(ko(NOW, AFTER), spoken, far);
    expect(follow(once, `${spoken} 네`, far).index).toBe(0);
    // nor over the one the star is waiting beside
    const waiting = say(ko(NOW, AFTER), NOW[0]);
    expect(waiting.f.index).toBe(1);
    expect(follow(waiting.f, `${waiting.spoken} ${spoken}`, far).index).toBe(1);
  });
});

describe("once the line under a sentence is full", () => {
  const SLIDE = ["상위 500대 가게의 98%가 이 방법을 사용합니다.", "그리고 주인의 88%는 손님이 줄었다고 답했습니다."];
  it("goes on to the next one, however badly the rest was heard", () => {
    const a = say(ko(SLIDE), "상위 오백 때 가게 구십팔 퍼센트 이 방버블 사용");
    expect(a.f).toMatchObject({ index: 1, at: -1 });
  });
  it("turns the slide only when the last word has had time to be said", () => {
    const long = ko(["지난여름 제주에 다녀온 이야기를 들려드리겠습니다."], ["먼저 일정입니다."]);
    const a = say(long, "지난여름 제주에 다녀온 이야기를 들려");
    expect(a.f.slideDone).toBe(false);
    expect(say(a.f, "뜨리게쓰", a.spoken).f.slideDone).toBe(true);
  });
});

describe("an ending the recognizer writes anew (2027-01-02)", () => {
  const SCRIPT = [
    "예약을 받을 때 가장 힘든 점을 물었더니, 전화가 몰리는 시간을 놓치는 것이라는 답이 나왔습니다.",
    "단골 이름을 자꾸 잊어버린다는 답도 있었습니다.",
  ];
  const BEGUN = "예약을 받을 때 가장 힘든 점을 물었더니 전화가 몰리는 시간을 놓치는 것이라는";

  it("does not bring the highlight back to the sentence that was over", () => {
    let f = createFollower(SCRIPT, [], "ko");
    for (const heard of [BEGUN, `${BEGUN} 답이 나왔습니다`]) f = follow(f, heard);
    expect(f.index).toBe(1);
    for (const heard of [`${BEGUN} 점이`, `${BEGUN} 점이 드러났습니다`]) {
      f = follow(f, heard);
      expect(f.index).toBe(1);
    }
  });

  it("still goes back when the sentence is said once more", () => {
    let f = createFollower(SCRIPT, [], "ko");
    const once = `${BEGUN} 답이 나왔습니다`;
    for (const heard of [BEGUN, once, `${once} 예약을 받을 때 가장 힘든 점을 물었더니`]) f = follow(f, heard);
    expect(f.index).toBe(0);
  });
});

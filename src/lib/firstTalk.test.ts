import { describe, expect, it } from "vitest";
import { firstTalkInfo, isA, listener, listeners, nextStep, NO_ANSWERS, preparing } from "./firstTalk";

const contest = { ...NO_ANSWERS, kind: "contest" as const, minutes: 10 };

describe("first talk", () => {
  it("asks kind, time and criteria; who listens is filled in beforehand", () => {
    expect(nextStep(NO_ANSWERS)).toBe("kind");
    expect(nextStep({ ...NO_ANSWERS, kind: "contest" })).toBe("minutes");
    expect(nextStep(contest)).toBe("criteria");
    expect(nextStep({ ...contest, hasCriteria: false })).toBe("pdf");
    expect(listener(contest)).toBe("심사위원");
    expect(listener({ ...NO_ANSWERS, kind: "other", other: "졸업 작품" })).toBe("일반 청중");
    expect(listeners("class")).toEqual(["교수", "학생", "심사위원", "투자자", "일반 청중"]);
  });

  it("ends the sentence by the last letter", () => {
    expect(isA("교수")).toBe("예요");
    expect(isA("심사위원")).toBe("이에요");
    expect(isA("PM")).toBe("이에요");
  });

  it("names the default criteria only when none were given", () => {
    expect(preparing(contest, false)).toEqual({ by: "공모전 심사 기준", points: ["문제 정의", "해결 방법", "차별점", "실현 가능성", "기대 효과"] });
    expect(preparing(contest, true).points).toEqual(["심사 기준", "공모전·대회 발표", "심사위원", "10분"]);
    expect(preparing({ ...contest, kind: "other", other: "졸업 작품" }, false).by).toBe("졸업 작품 발표");
  });

  it("drops criteria when there are none after all", () => {
    const file = new File(["x"], "표.png");
    const a = { ...contest, criteriaText: "창의성 30점" };
    expect(firstTalkInfo({ ...a, hasCriteria: true }, "최종 발표.pdf", [file])).toEqual({
      name: "최종 발표",
      context: { kind: "contest", name: "" },
      targetSec: 600,
      audience: ["심사위원"],
      criteriaText: "창의성 30점",
      criteriaFiles: [file],
    });
    expect(firstTalkInfo({ ...a, hasCriteria: false }, "a.pdf", [file])).toMatchObject({ criteriaText: undefined, criteriaFiles: [] });
  });
});

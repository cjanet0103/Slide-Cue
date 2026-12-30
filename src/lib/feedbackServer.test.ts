// @vitest-environment node
import Anthropic from "@anthropic-ai/sdk";
import { expect, it } from "vitest";
import type { FeedbackTalk } from "./feedback";
import { analyse } from "./feedbackServer";

const talk: FeedbackTalk = { slides: ["안녕하세요.", ""], kind: "contest", audience: ["심사위원"], targetSec: 300, criteriaText: "" };
const answer = {
  criteria: [{ name: "창의성", points: 20, met: "no", reason: "다른 점이 없어요." }],
  talk: [
    { about: "time", met: "part", reason: "짧아요." },
    { about: "audience", met: "yes", reason: "인사해요." },
  ],
  notes: [{ slide: 1, original: "안녕하세요.", about: "청중", problem: "소개가 없어요", advice: "이름을 말해요.", suggestion: "[이름] 팀입니다.", add: true }],
};

/** Never goes out: the answer is given here. */
function fake(stop_reason = "end_turn", said = JSON.stringify(answer)) {
  const sent: { body: string }[] = [];
  const ai = new Anthropic({
    apiKey: "none",
    maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push({ body: String(init?.body) });
      return Response.json({ type: "message", role: "assistant", stop_reason, content: [{ type: "thinking", thinking: "", signature: "" }, { type: "text", text: said }], usage: {} });
    },
  });
  return { ai, sent };
}

it("sends the talk and the criteria files, without their names", async () => {
  const { ai, sent } = fake();
  const files = [new File(["png"], "비밀 이름.png", { type: "image/png" }), new File(["pdf"], "b.pdf", { type: "application/pdf" })];
  const feedback = await analyse(ai, talk, files);
  expect(feedback.looked).toEqual(["심사 기준 1개", "청중", "발표 상황", "발표 시간", "대본"]);
  expect(feedback.given).toBe(true);
  expect(feedback.talk.map((t) => [t.name, t.met])).toEqual([["심사위원", "yes"], ["발표 시간 5분", "part"]]);
  expect(feedback.notes.map((n) => [n.slide, n.original])).toEqual([[0, "안녕하세요."]]);
  const [{ body }] = sent;
  expect(JSON.parse(body).messages[0].content.map((b: { type: string }) => b.type)).toEqual(["image", "document", "text"]);
  for (const s of ["안녕하세요.", "공모전·대회", "심사위원", "5분"]) expect(body).toContain(s);
  expect(body).not.toContain("비밀 이름");
});

it("names only what the presenter gave", async () => {
  const { ai, sent } = fake();
  const feedback = await analyse(ai, { slides: talk.slides, audience: [], criteriaText: "" }, []);
  expect(feedback).toMatchObject({ looked: ["대본"], given: false, talk: [] });
  expect(sent[0].body).toContain("주어진 심사 기준이 없습니다");
});

it("takes nothing from an answer that was refused, cut off or broken", async () => {
  for (const reason of ["refusal", "max_tokens", "schema_enforcement_failed"]) await expect(analyse(fake(reason).ai, talk, [])).rejects.toThrow();
  await expect(analyse(fake("end_turn", "{").ai, talk, [])).rejects.toThrow();
});

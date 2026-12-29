import { db, type Run } from "./db";

/**
 * The talk a first-time visitor finds in 내 발표 (PRD 5단계, T15).
 * To swap it: replace public/sample/slidecue.pdf and the texts here, one entry per slide.
 */
export const SAMPLE_ID = "sample";
const PDF_URL = "/sample/slidecue.pdf";
const SEEN_KEY = "slidecue.sampleSeen";

export const SAMPLE_SCRIPT = [
  "안녕하세요.\n발표 연습을 도와주는 슬라이드큐를 소개하겠습니다.",
  "혼자 연습하면 어디에서 시간이 길어졌는지 알기 어렵습니다.\n무엇을 빠뜨렸는지도 기억나지 않습니다.",
  "슬라이드큐에서는 말하는 곳에 선이 따라옵니다.\n마지막 문장을 말하면 다음 슬라이드로 넘어갑니다.",
  "연습이 끝나면 말 빠르기와 시간을 보여 줍니다.\n빠뜨린 문장과 꼬인 문장도 알려 줍니다.\n이제 직접 연습해 보세요.",
];

/** One rehearsal already done, so the results can be looked at before speaking: what was said, and for how long. */
const SAID: { text: string; ms: number }[] = [
  { text: "안녕하세요 발표 연습을 도와주는 슬라이드큐를 소개하겠습니다", ms: 5500 },
  { text: "혼자 연습하면 어디에서 시간이 길어졌는지 알기 어렵습니다", ms: 4000 },
  { text: "저희 서비스를 켜고 대본을 읽으면 지금 읽는 자리를 표시해 줍니다 마지막 문장을 말하면 다음 슬라이드로 넘어갑니다", ms: 12000 },
  { text: "연습이 끝나면 말 빠르기와 시간을 보여 줍니다 빠뜨린 문장과 빠뜨린 문장과 꼬인 문장도 알려 줍니다 이제 직접 연습해 보세요", ms: 10000 },
];

const TARGET_SEC = 60;

export function sampleRun(startedAt: number): Run {
  const totalMs = SAID.reduce((sum, s) => sum + s.ms, 0);
  let at = 0;
  return {
    id: "sample-run",
    projectId: SAMPLE_ID,
    mode: "rehearsal",
    scriptVersionId: "sample-script",
    startedAt,
    endedAt: startedAt + totalMs,
    totalMs,
    slideMs: SAID.map((s) => s.ms),
    visits: SAID.map((s, slide) => ({ slide, startMs: at, endMs: (at += s.ms) })),
    targetSec: TARGET_SEC,
    transcripts: SAID.map((s, slide) => ({ slide, text: s.text })),
    memo: "예시로 넣어 둔 연습 기록이에요",
  };
}

/** Puts the sample in, once per browser: not for someone who already has decks, and never again after it is deleted. */
export async function offerSample(empty: boolean): Promise<void> {
  if (localStorage.getItem(SEEN_KEY)) return;
  if (empty) {
    const res = await fetch(PDF_URL);
    if (!res.ok) return; // tried again on the next visit
    const blob = await res.blob();
    const now = Date.now();
    await db.transaction("rw", db.projects, db.pdfs, db.scriptVersions, db.runs, async () => {
      // Another tab may have been quicker, or a deck was made meanwhile.
      if (await db.projects.count()) return;
      await db.projects.add({
        id: SAMPLE_ID,
        name: "SlideCue 소개",
        createdAt: now,
        updatedAt: now,
        pageCount: SAMPLE_SCRIPT.length,
        currentScriptVersionId: "sample-script",
        targetSec: TARGET_SEC,
        context: { kind: "other", name: "예시" },
      });
      await db.pdfs.add({ projectId: SAMPLE_ID, blob });
      await db.scriptVersions.add({ id: "sample-script", projectId: SAMPLE_ID, createdAt: now, locked: true, slides: SAMPLE_SCRIPT });
      await db.runs.add(sampleRun(now));
    });
  }
  localStorage.setItem(SEEN_KEY, "1");
}

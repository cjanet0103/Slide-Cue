import { db, type Run } from "./db";

/**
 * The talk a first-time visitor finds in 내 발표 (PRD 5단계, T15).
 * To swap it: replace public/sample/slidecue.pdf and the texts here, one entry per slide.
 */
export const SAMPLE_ID = "sample";
const PDF_URL = "/sample/slidecue.pdf";
const SEEN_KEY = "slidecue.sampleSeen";

export const SAMPLE_SCRIPT = [
  "안녕하세요.\n말하는 대로 대본이 따라오는 발표 연습 서비스, 슬라이드큐입니다.",
  "분명히 외웠는데, 앞에 서면 머리가 하얘집니다.\n대본을 다시 봐도 읽던 줄을 못 찾고, 슬라이드를 넘기다 하던 말이 끊깁니다.\n연습을 끝내도 어디를 고쳐야 할지 모릅니다.",
  "슬라이드큐는 말하는 만큼 대본을 따라갑니다.\n잠깐 눈을 떼도 지금 말할 곳이 바로 보입니다.",
  "마지막 문장까지 말하면 다음 장이 저절로 뜹니다.\n손으로 넘기지 않아도 발표 흐름이 이어집니다.",
  "연습이 끝나면 고칠 곳만 보여 줍니다.\n빠뜨린 문장과 꼬인 문장, 장마다 걸린 시간까지 한눈에 볼 수 있습니다.",
  "휴대폰 타이머는 시간만 알려 주고, 발표자 노트는 대본만 보여 줍니다.\n슬라이드큐는 말하는 곳을 따라가고, 빠뜨린 문장까지 찾아 줍니다.",
  "연습은 무료입니다.\n대본을 고칠 때마다 AI 피드백을 받을 수 있는 30일 이용권도 준비하고 있습니다.",
  "이제 외우지 말고 그냥 말하세요.\n다음 발표 전에 딱 한 번, 소리 내어 연습해 보세요.",
];

/** The slides' headings run over two lines, and the PDF alone would give only the first. */
export const SAMPLE_TITLES = [
  "말하는 대로 따라오는 대본",
  "분명히 외웠는데, 왜 하얘질까요?",
  "말하는 만큼 대본이 따라와요",
  "끝까지 말하면 다음 장이 떠요",
  "고칠 곳만 콕 집어 줘요",
  "타이머와 노트가 못 하던 일이에요",
  "연습은 무료, 코칭은 이용권으로",
  "이제 외우지 말고 그냥 말하세요",
];

/** One rehearsal already done, so the results can be looked at before speaking: what was said, and for how long. */
const SAID: { text: string; ms: number }[] = [
  { text: "안녕하세요 말하는 대로 대본이 따라오는 발표 연습 서비스 슬라이드큐입니다", ms: 6500 },
  { text: "분명히 외웠는데 앞에 서면 머리가 하얘집니다 대본을 다시 봐도 읽던 줄을 못 찾고 슬라이드를 넘기다 하던 말이 끊깁니다", ms: 7500 },
  { text: "슬라이드큐는 말하는 만큼 대본을 따라갑니다 고개를 들었다가 돌아와도 제 자리를 금방 알 수 있어요", ms: 12500 },
  { text: "마지막 문장까지 말하면 다음 장이 저절로 뜹니다 손으로 넘기지 않아도 발표 흐름이 이어집니다", ms: 8000 },
  { text: "연습이 끝나면 고칠 곳만 보여 줍니다 빠뜨린 문장과 빠뜨린 문장과 꼬인 문장 장마다 걸린 시간까지 한눈에 볼 수 있습니다", ms: 11000 },
  { text: "휴대폰 타이머는 시간만 알려 주고 발표자 노트는 대본만 보여 줍니다 슬라이드큐는 말하는 곳을 따라가고 빠뜨린 문장까지 찾아 줍니다", ms: 11500 },
  { text: "연습은 무료입니다 대본을 고칠 때마다 AI 피드백을 받을 수 있는 30일 이용권도 준비하고 있습니다", ms: 9500 },
  { text: "이제 외우지 말고 그냥 말하세요 다음 발표 전에 딱 한 번 소리 내어 연습해 보세요", ms: 8500 },
];

const TARGET_SEC = 90;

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
        slideTitles: SAMPLE_TITLES,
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

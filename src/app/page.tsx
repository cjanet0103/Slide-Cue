import type { Metadata } from "next";
import Link from "next/link";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import styles from "@/components/public/Landing.module.css";
import { LandingMotion } from "@/components/public/LandingMotion";
import { PublicShell } from "@/components/public/PublicShell";
import { ONE_SENTENCE, SHORT_INTRO, TAGLINE } from "@/lib/copy";

export const metadata: Metadata = {
  title: "SlideCue · 말하는 대로 대본이 따라오는 발표 연습",
  description: `${ONE_SENTENCE} ${SHORT_INTRO}`,
  alternates: { canonical: "/" },
};

// The app's own example talk.
const SCRIPT = [
  "안녕하세요, 이력서 작성 서비스 스크리비의 김민지입니다.",
  "국내 취업 준비생은 약 40만 명이고, 그중 해외 지원을 준비하는 학생은 해마다 늘고 있습니다.",
  "하지만 한국식 자기소개서와 해외 이력서는 쓰는 방식이 완전히 다릅니다.",
  "저희는 경험을 몇 줄 메모하는 것만으로 지원할 직무에 맞는 이력서를 만들어 드립니다.",
  "지금부터 어떻게 작동하는지 보여드리겠습니다.",
];
const STAGE_SCRIPT = ["첫 문장부터 막힌 적 있으시죠?", "그래서 저희가 준비했습니다."];

const USES = [
  { title: "수업 발표", text: "정해진 시간 안에 끝내야 할 때, 어느 슬라이드가 길었는지 찾아요." },
  { title: "공모전", text: "심사위원을 보면서도 준비한 문장을 놓치지 않아요." },
  { title: "창업 피칭", text: "연습할수록 입에 붙는 표현으로 대본을 다듬어요." },
];

const FAQ = [
  { q: "무료인가요?", a: "네, 발표 연습은 무료예요. AI 대본 피드백도 한 번은 무료로 받을 수 있어요." },
  {
    q: "제 자료가 서버로 올라가나요?",
    a: "PDF와 연습 기록은 이 브라우저에만 저장되고, 말소리도 기기 안에서만 인식해요. 대본은 AI 피드백을 받겠다고 동의했을 때만 분석을 위해 보내요.",
  },
  { q: "로그인해야 하나요?", a: "예시 발표는 로그인 없이 열 수 있어요. 내 PDF를 올릴 때 구글 계정으로 로그인해요." },
  {
    q: "어디에서 쓸 수 있나요?",
    a: "컴퓨터의 크롬에서 가장 잘 돼요. 아이패드에서도 연습할 수 있지만, 대본은 아직 직접 넘겨야 해요.",
  },
];

/** Script lines; LandingMotion follows them word by word. Plain text without it. */
function Lines({ lines }: { lines: string[] }) {
  return lines.map((line) => (
    <p key={line}>
      <i aria-hidden="true" />
      {line.split(" ").map((word, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span data-word>{word}</span>
        </span>
      ))}
    </p>
  ));
}

export default function Home() {
  return (
    <PublicShell wide>
      <main className={styles.landing}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <span className={styles.spot} data-l="spot" aria-hidden="true">
              <svg viewBox="-18 -18 36 36">
                <path fill="var(--color-primary)" d={SYMBOL_PATH} />
              </svg>
            </span>
            <h1>
              {TAGLINE[0]}
              <br />
              {TAGLINE[1]}
            </h1>
            <p className={styles.lead}>
              소리 내어 연습하면 지금 말하는 문장을 짚어 주고, 끝나면 고칠 문장을 찾아 줘요.
            </p>
            <div className={styles.actions}>
              <Link href="/app" className={styles.button}>
                내 자료로 연습하기
              </Link>
              <Link href="/guides/presentation-rehearsal" className={styles.textLink}>
                사용 가이드 보기
              </Link>
            </div>
          </div>
        </section>

        <section className={`${styles.pin} ${styles.read}`} data-l="read">
          <div className={styles.stick}>
            <div className={styles.wrap}>
              <h2>
                눈을 뗐다 돌아와도
                <br />
                어디까지 말했는지 보여요
              </h2>
              <div className={styles.desk}>
                <div className={styles.window}>
                  <div className={styles.bar} aria-hidden="true">
                    <i className={styles.dot} />
                    <span>연습 중</span>
                    <b data-l="total">03:47</b>
                    <i className={styles.sep} />
                    <span>슬라이드</span>
                    <b data-l="slide">00:00</b>
                  </div>
                  <div className={styles.script} data-l="script">
                    <Lines lines={SCRIPT} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.pin} ${styles.result}`} data-l="result">
          <div className={styles.stick}>
            <div className={styles.wrap}>
              <div>
                <h2>
                  연습이 끝나면
                  <br />
                  고칠 문장만 남아요
                </h2>
                <p className={styles.lead}>말 빠르기와 슬라이드마다 걸린 시간도 함께 보여 줘요.</p>
              </div>
              <ul className={styles.rows}>
                <li data-row>
                  <i data-slot />
                  <div>
                    <b>빠뜨렸어요</b>
                    <span>
                      저희 서비스는 <mark>지금 무료로</mark> 쓸 수 있습니다.
                    </span>
                  </div>
                </li>
                <li data-row>
                  <i data-slot />
                  <div>
                    <b>대본과 달라요</b>
                    <span>
                      이력서를 <mark>만들어 주는</mark> 서비스를 소개해 드릴게요. 더 자연스러우면 대본에 바로 반영해요.
                    </span>
                  </div>
                </li>
                <li data-row>
                  <i data-slot />
                  <div>
                    <b>말이 꼬였어요</b>
                    <span>
                      해외 지원을 <mark>준비하는 준비하는</mark> 학생은 해마다 늘고 있습니다.
                    </span>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className={`${styles.pin} ${styles.stage}`} data-l="stage">
          <div className={styles.stick}>
            <div className={styles.wrap}>
              <div>
                <h2>청중은 슬라이드만 봐요</h2>
                <p className={styles.lead}>마지막 문장을 말하면 다음 슬라이드로 넘어가요.</p>
              </div>
              <div className={styles.screens}>
                <figure>
                  <div className={styles.slide} aria-hidden="true">
                    <div className={styles.one}>
                      <strong>
                        이력서, 어디서부터
                        <br />
                        써야 할까요?
                      </strong>
                      <em>고객 문제</em>
                    </div>
                    <div className={styles.two}>
                      <strong>
                        메모 몇 줄이면
                        <br />
                        이력서가 돼요
                      </strong>
                      <em>해결책</em>
                    </div>
                  </div>
                  <figcaption>프로젝터</figcaption>
                </figure>
                <figure>
                  <div className={styles.note}>
                    <div className={styles.script} data-l="script2">
                      <Lines lines={STAGE_SCRIPT} />
                    </div>
                  </div>
                  <figcaption>내 노트북</figcaption>
                </figure>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.uses}>
          <div className={styles.wrap}>
            <h2>이런 발표를 앞두고 있다면</h2>
            <ul>
              {USES.map((u) => (
                <li key={u.title}>
                  <b>{u.title}</b>
                  <span>{u.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={styles.faq}>
          <div className={styles.wrap}>
            <h2>시작하기 전에</h2>
            <dl>
              {FAQ.map((f) => (
                <div key={f.q}>
                  <dt>{f.q}</dt>
                  <dd>{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={styles.end} data-l="end">
          <canvas className={styles.pile} data-l="pile" aria-hidden="true" />
          <div className={styles.wrap}>
            <h2>
              이제 소리 내어
              <br />
              연습해 볼까요
            </h2>
            <Link href="/app" className={styles.button}>
              내 자료로 연습하기
            </Link>
          </div>
        </section>
        <LandingMotion />
      </main>
    </PublicShell>
  );
}

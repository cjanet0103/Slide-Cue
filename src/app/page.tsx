import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import styles from "@/components/public/Landing.module.css";
import { LandingMotion } from "@/components/public/LandingMotion";
import pace from "@/components/editor/PaceBadge.module.css";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  FileIcon,
  FullscreenIcon,
  HomeIcon,
  PauseIcon,
  PlusIcon,
  SidebarIcon,
  StopIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { REST_BARS } from "@/components/brand/starBars";
import { PublicShell } from "@/components/public/PublicShell";
import { ONE_SENTENCE, SHORT_INTRO, TAGLINE } from "@/lib/copy";

export const metadata: Metadata = {
  title: "SlideCue · 말하는 대로 대본이 따라오는 발표 연습",
  description: `${ONE_SENTENCE} ${SHORT_INTRO}`,
  alternates: { canonical: "/" },
};

// A talk about SlideCue, slide by slide as in the app. *bold*, /italic/, _underlined_; ~ is a space inside a mark, + joins what follows it.
const SLIDES = [
  {
    title: "분명히 외웠는데, 왜 하얘질까요?",
    lines: ["대본을 다시 봐도 *읽던~줄*+을 못 찾습니다.", "/하던~말/+이 끊기면 마음도 급해지죠."],
  },
  {
    title: "말하는 만큼 대본이 따라와요",
    lines: ["*SlideCue*+는 목소리를 듣고 대본을 따라갑니다.", "청중을 보다가도 _다음~문장_+이 바로 보입니다."],
  },
  {
    title: "고칠 곳만 콕 집어 줘요",
    lines: [], // the round buttons stand there
  },
];
const STAGE_SCRIPT = ["말하는 만큼 대본이 따라옵니다.", "이제 *고칠~곳*+을 함께 볼까요?"];

/** The kinds of talk a deck can have in the app (연구·학회, 강연·행사 and 기타 left out), each with the first line of such a talk. */
const USES = [
  { photo: "talkClass", title: "수업", line: "3조 발표를 시작하겠습니다.", text: "정해진 시간 안에 끝내야 할 때, 어느 슬라이드가 길었는지 찾아요." },
  { photo: "talkContest", title: "공모전·대회", line: "저희가 주목한 문제는 이것입니다.", text: "심사위원을 보면서도 준비한 문장을 놓치지 않아요." },
  { photo: "talkClub", title: "동아리·대외활동", line: "지난 한 학기 활동을 소개할게요.", text: "말할 때 더 자연스러웠던 표현으로 대본을 다듬어요." },
  { photo: "talkPitch", title: "투자", line: "시장은 이미 움직이고 있습니다.", text: "투자자의 눈으로 본 AI 피드백을 대본에 반영해요." },
  { photo: "talkWork", title: "업무", line: "이번 분기 성과를 보고드리겠습니다.", text: "보고 전에 너무 빠르게 말한 슬라이드를 확인해요." },
  { photo: "talkInterview", title: "면접", line: "1분 자기소개를 시작하겠습니다.", text: "준비한 답변에서 빠뜨린 문장을 바로 확인해요." },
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

const MARKS: Record<string, string> = { "*": styles.bold, "/": styles.italic, _: styles.underline };

/** Script lines; LandingMotion follows them word by word. Plain text without it. */
function Lines({ lines }: { lines: string[] }) {
  return lines.map((line) => (
    <p key={line}>
      <i aria-hidden="true" />
      {line.split(" ").map((group, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className={styles.tied}>
            {group.split("+").map((word) => {
              const look = MARKS[word[0]];
              return (
                <span key={word} data-word className={look}>
                  {(look ? word.slice(1, -1) : word).replaceAll("~", "\u00a0")}
                </span>
              );
            })}
          </span>
        </Fragment>
      ))}
    </p>
  ));
}

/** The round buttons of a rehearsal and the pace beside them, as a picture; LandingMotion moves the star and the word. */
function RehearsalButtons() {
  return (
    <div className={styles.fab} aria-hidden="true">
      <p className={`${pace.badge} ${pace.good}`} data-l="pace">
        <svg width={18} height={18} viewBox="-19 -19 38 38">
          {REST_BARS.map((length, k) => (
            <line
              key={k}
              x1={6.5}
              x2={17}
              pathLength={100}
              transform={`rotate(${45 * k - 22.5})`}
              style={{ strokeDasharray: `${length} 300` }}
            />
          ))}
        </svg>
        <span>적당해요</span>
      </p>
      <i className={styles.quiet}>
        <PauseIcon width={26} height={26} />
      </i>
      <i>
        <StopIcon width={20} height={20} />
      </i>
    </div>
  );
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
                눈을 뗐다 돌아와도 <br />
                어디까지 말했는지 보여요
              </h2>
              <div className={styles.laptop} data-l="laptop">
                <div className={styles.window}>
                  <div className={styles.desk}>
                    <div className={styles.rail} aria-hidden="true">
                      <SidebarIcon />
                      <PlusIcon />
                      <HomeIcon />
                      <CalendarIcon />
                      <UserIcon />
                    </div>
                    <div className={styles.app}>
                      <div className={styles.bar} aria-hidden="true">
                        <ArrowLeftIcon />
                        <span className={styles.file}>
                          <FileIcon />
                          여러분, 반가워요!
                        </span>
                        <div className={styles.clocks}>
                          <i className={styles.dot} />
                          <span>연습 중</span>
                          <b data-l="total">00:00</b>
                          <span className={styles.target}>/ 01:30</span>
                          <i className={styles.sep} />
                          <span>슬라이드</span>
                          <b className={styles.small} data-l="slide">
                            00:00
                          </b>
                        </div>
                        <EyeIcon />
                        <FullscreenIcon />
                      </div>
                      <div className={styles.view}>
                        <div className={styles.viewer} aria-hidden="true">
                          <i className={styles.arrow}>
                            <ChevronLeftIcon />
                          </i>
                          <div className={styles.shown} data-l="shown" data-slide="0" />
                          <i className={styles.arrow}>
                            <ChevronRightIcon />
                          </i>
                          <span className={styles.count}>
                            <b data-l="count">1</b> / 3
                          </span>
                        </div>
                        <div className={styles.script} data-l="script">
                          {SLIDES.map((s, i) => (
                            <div key={s.title} className={styles.part} data-part={i < 2 ? "said" : "next"}>
                              <span className={styles.no}>{String(i + 1).padStart(2, "0")}</span>
                              <div>
                                <h3>{s.title}</h3>
                                <Lines lines={s.lines} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <RehearsalButtons />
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
                    <div className={styles.found}>
                      <b>대본과 달라요</b>
                      <small>슬라이드 1</small>
                      <em className={styles.adopt}>
                        <span>대본에 반영</span>
                        <span aria-hidden="true">
                          <CheckIcon />
                          반영했어요
                        </span>
                      </em>
                    </div>
                    <p className={styles.written}>
                      <small>대본</small>
                      <span className={styles.swap}>
                        <span>대본을 다시 봐도 읽던 줄을 못 찾습니다.</span>
                        <span aria-hidden="true">고개를 들었다 다시 보면 읽던 줄을 못 찾습니다.</span>
                      </span>
                    </p>
                    <p>
                      <small>한 말</small>
                      <span>
                        <mark>고개를 들었다 다시 보면</mark> 읽던 줄을 못 찾습니다.
                      </span>
                    </p>
                  </div>
                </li>
                <li data-row>
                  <i data-slot />
                  <div>
                    <div className={styles.found}>
                      <b>빠뜨렸어요</b>
                      <small>슬라이드 2</small>
                      <em>대본에서 빼기</em>
                    </div>
                    <p className={styles.written}>
                      <small>대본</small>
                      <span>
                        <del>청중을 보다가도 다음 문장이 바로 보입니다.</del>
                      </span>
                    </p>
                    <p>
                      <small>한 말</small>
                      <span className={styles.unsaid}>이 문장은 말하지 않았어요</span>
                    </p>
                  </div>
                </li>
                <li data-row>
                  <i data-slot />
                  <div>
                    <div className={styles.found}>
                      <b>말이 꼬였어요</b>
                      <small>슬라이드 3</small>
                    </div>
                    <p className={styles.written}>
                      <small>대본</small>
                      <span>빠뜨린 문장과 말이 꼬인 곳을 찾아 줍니다.</span>
                    </p>
                    <p>
                      <small>한 말</small>
                      <span>
                        <mark>빠뜨린 문장과 빠뜨린 문장과</mark> 말이 꼬인 곳을 찾아 줍니다.
                      </span>
                    </p>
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
                        말하는 만큼
                        <br />
                        대본이 따라와요
                      </strong>
                      <em>잠깐 눈을 떼도 지금 말할 곳이 바로 보여요</em>
                    </div>
                    <div className={styles.two}>
                      <strong>
                        고칠 곳만
                        <br />
                        콕 집어 줘요
                      </strong>
                      <em>빠뜨린 문장, 꼬인 문장을 한눈에 찾아요</em>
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
            {/* Plain radio buttons, so the cards open by press and arrow keys without any script */}
            <div className={styles.talks} role="radiogroup" aria-label="발표 종류">
              {USES.map((u, i) => (
                <label key={u.title} className={styles.talk}>
                  <input type="radio" name="talk" defaultChecked={i === 0} />
                  <i className={styles[u.photo]} />
                  <svg className={styles.talkStar} viewBox="-18 -18 36 36" aria-hidden="true">
                    <path d={SYMBOL_PATH} />
                  </svg>
                  <span className={styles.talkName} aria-hidden="true">
                    {u.title.split("·").map((word) => (
                      <span key={word}>{word}</span>
                    ))}
                  </span>
                  <span className={styles.talkText}>
                    <b>{u.title}</b>
                    <span>{u.text}</span>
                    {/* its first line, followed as in the app */}
                    <span className={styles.talkLine} aria-hidden="true">
                      {u.line}
                      <i />
                      <svg viewBox="-18 -18 36 36">
                        <path d={SYMBOL_PATH} />
                      </svg>
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.faq} id="faq">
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
          <canvas className={styles.days} data-l="days" aria-hidden="true" />
          <div className={styles.wrap}>
            <div className={styles.dial} data-l="dial" aria-hidden="true">
              <svg viewBox="-18 -18 36 36">
                <path d={SYMBOL_PATH} />
              </svg>
            </div>
            <h2>
              발표가 다가오기 전에
              <br />
              소리 내어 연습해 볼까요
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

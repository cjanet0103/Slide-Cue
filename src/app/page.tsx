import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public/PublicShell";
import { HeroDemo } from "@/components/public/HeroDemo";
import {
  BarsIcon,
  CheckIcon,
  ClockIcon,
  EyeIcon,
  FileIcon,
  LaptopIcon,
  LockIcon,
  MicIcon,
  PenIcon,
  ScreenIcon,
} from "@/components/public/PublicIcons";
import styles from "@/components/public/Public.module.css";

export const metadata: Metadata = {
  title: "SlideCue · 슬라이드별 시간과 대본을 함께 연습하는 발표 연습",
  description:
    "발표 PDF와 대본을 올리고 소리 내어 연습하세요. 슬라이드마다 걸린 시간을 회차별로 비교하고, 말하는 구절을 대본에서 따라가며, 실제로 말한 표현으로 대본을 다듬어요. 로그인 없이 브라우저에서 바로.",
  alternates: { canonical: "/" },
};

const PROBLEMS = [
  { icon: ClockIcon, text: "전체 시간만 재서, 어느 장에서 길어졌는지 몰라요" },
  { icon: EyeIcon, text: "청중을 보다 대본으로 돌아오면, 어디까지 말했는지 놓쳐요" },
  { icon: PenIcon, text: "연습 때 더 자연스럽게 말한 표현이 대본에는 없어요" },
];

// 1회차 vs 2회차 on the same three slides (seconds)
const RUNS = [
  { name: "고객 문제", a: 72, b: 54 },
  { name: "해결책", a: 48, b: 46 },
  { name: "시장 규모", a: 65, b: 58 },
];
const RUN_MAX = 80;
const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`);

const FLOW = [
  { icon: FileIcon, title: "PDF와 대본", text: "자료를 올리고 장마다 대본을 붙여요" },
  { icon: MicIcon, title: "소리 내어 연습", text: "마이크 버튼 하나로 시작해요" },
  { icon: BarsIcon, title: "길어진 장 찾기", text: "회차마다 장별 시간을 비교해요" },
  { icon: PenIcon, title: "말한 대로 다듬기", text: "고른 문장만 대본에 반영해요" },
];

export default function Home() {
  return (
    <PublicShell>
      <main>
        {/* Hero */}
        <section className={`${styles.wrap} ${styles.hero}`}>
          <h1 className={styles.heroTitle}>
            고칠 장이 보이는
            <br />
            <span className={styles.spoken}>발표 연습</span>
            <span className={styles.heroStar} aria-hidden="true">
              ✱
            </span>
          </h1>
          <p className={styles.heroText}>
            슬라이드마다 걸린 시간을 재고, 말하는 대로 대본을 따라가고, 실제로 말한 표현으로 대본을 다듬어요.
          </p>
          <div className={styles.actions}>
            <Link href="/app" className={styles.primary}>
              내 자료로 연습하기
            </Link>
            <Link href="/guides/presentation-rehearsal" className={styles.textLink}>
              사용 가이드 보기
            </Link>
          </div>
        </section>

        <section className={styles.wrap} aria-label="연습 화면">
          <div className={styles.demoStage}>
            <HeroDemo />
          </div>
        </section>

        {/* Problems */}
        <section className={`${styles.wrap} ${styles.block}`}>
          <h2 className={styles.blockTitle}>발표 연습, 이런 적 있죠</h2>
          <ul className={styles.problems}>
            {PROBLEMS.map(({ icon: Icon, text }) => (
              <li key={text} className={styles.problem}>
                <span className={styles.iconDot}>
                  <Icon />
                </span>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Feature 1: time per slide */}
        <section className={`${styles.wrap} ${styles.feature}`}>
          <div className={styles.featureWords}>
            <span className={styles.iconDot}>
              <BarsIcon />
            </span>
            <h2 className={styles.featureTitle}>어느 장이 길었는지 막대로 보여요</h2>
            <p className={styles.featureText}>
              시작 버튼 하나로 전체 시간과 장마다 걸린 시간을 함께 재요. 회차를 거듭하면 줄어든 장과 그대로인 장이
              바로 보여요. 팀 발표라면 파트별 목표 시간도 정할 수 있어요.
            </p>
          </div>
          <figure className={styles.featureArt} aria-label="1회차와 2회차의 슬라이드별 시간 비교">
            <div className={styles.legend} aria-hidden="true">
              <span>
                <i className={styles.keyA} /> 1회차
              </span>
              <span>
                <i className={styles.keyB} /> 2회차
              </span>
            </div>
            <ul className={styles.compareBars}>
              {RUNS.map((r) => (
                <li key={r.name}>
                  <span className={styles.compareName}>{r.name}</span>
                  <span className={styles.comparePair}>
                    <span className={styles.barA} style={{ width: `${(r.a / RUN_MAX) * 100}%` }} />
                    <span className={styles.barB} style={{ width: `${(r.b / RUN_MAX) * 100}%` }} />
                  </span>
                  <span className={styles.compareDelta}>
                    {clock(r.b)}
                    <em>{r.a - r.b > 0 ? `−${r.a - r.b}초` : "그대로"}</em>
                  </span>
                </li>
              ))}
            </ul>
          </figure>
        </section>

        {/* Feature 2: follow the script, slides on the projector */}
        <section className={`${styles.wrap} ${styles.feature} ${styles.featureFlip}`}>
          <div className={styles.featureWords}>
            <span className={styles.iconDot}>
              <MicIcon />
            </span>
            <h2 className={styles.featureTitle}>말하는 대로 대본이 따라와요</h2>
            <p className={styles.featureText}>
              말투가 대본과 조금 달라도 따라가요. 장의 마지막 문장을 말하면 다음 슬라이드로 넘어가게 할 수도 있어요.
              프로젝터를 연결하면 슬라이드만 띄우고, 대본은 노트북에만 보여요.
            </p>
          </div>
          <figure className={styles.featureArt} aria-label="노트북에는 대본, 프로젝터에는 슬라이드만">
            <div className={styles.screens}>
              <div className={styles.screen}>
                <span className={styles.screenLabel}>
                  <LaptopIcon width={16} height={16} /> 노트북
                </span>
                <p className={styles.screenScript}>
                  <span className={styles.screenDone}>오늘은 </span>
                  <span className={styles.screenNow}>
                    세 가지를 <span className={styles.nowrap}>말씀드릴게요<span className={styles.screenStar}>✱</span></span>
                  </span>
                </p>
              </div>
              <div className={`${styles.screen} ${styles.screenSlide}`}>
                <span className={styles.screenLabel}>
                  <ScreenIcon width={16} height={16} /> 프로젝터
                </span>
                <div className={styles.slideThumb}>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          </figure>
        </section>

        {/* Feature 3: refine from what was said */}
        <section className={`${styles.wrap} ${styles.feature}`}>
          <div className={styles.featureWords}>
            <span className={styles.iconDot}>
              <PenIcon />
            </span>
            <h2 className={styles.featureTitle}>실제로 말한 표현을 대본에 남겨요</h2>
            <p className={styles.featureText}>
              연습이 끝나면 대본과 말한 내용을 문장마다 나란히 보여줘요. 더 자연스러운 문장만 골라 반영하고, 지난
              연습은 그때 대본 그대로 남아요.
            </p>
          </div>
          <figure className={styles.featureArt} aria-label="대본 문장을 실제로 말한 표현으로 바꾸는 예시">
            <div className={styles.refine}>
              <p className={styles.bubbleOld}>
                <span className={styles.bubbleLabel}>
                  <FileIcon width={15} height={15} /> 대본
                </span>
                이력서를 만들 수 있는 서비스를 소개합니다.
              </p>
              <p className={styles.bubbleNew}>
                <span className={styles.bubbleLabel}>
                  <MicIcon width={15} height={15} /> 말한 내용
                </span>
                이력서를 만들어 주는 서비스를 소개해 드릴게요.
              </p>
              <span className={styles.applied}>
                <CheckIcon width={16} height={16} /> 대본에 반영
              </span>
            </div>
          </figure>
        </section>

        {/* Flow */}
        <section className={`${styles.wrap} ${styles.block}`}>
          <h2 className={styles.blockTitle}>네 단계로 끝나요</h2>
          <ol className={styles.flow}>
            {FLOW.map(({ icon: Icon, title, text }) => (
              <li key={title} className={styles.flowStep}>
                <span className={styles.flowIcon}>
                  <Icon />
                </span>
                <h3 className={styles.flowTitle}>{title}</h3>
                <p className={styles.flowText}>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Closing band */}
        <section className={styles.band}>
          <div className={`${styles.wrap} ${styles.bandInner}`}>
            <span className={styles.bandIcon}>
              <LockIcon />
            </span>
            <div className={styles.bandWords}>
              <h2 className={styles.bandTitle}>자료는 이 브라우저에만 저장돼요</h2>
              <p className={styles.bandText}>PDF와 대본, 연습 기록은 서버로 보내지 않아요. 말소리는 기기 안에서 인식하고, 동의했을 때만 Google 서버로 보내요.</p>
            </div>
            <Link href="/app" className={styles.primary}>
              내 자료로 연습하기
            </Link>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public/PublicShell";
import styles from "@/components/public/Public.module.css";

export const metadata: Metadata = {
  title: "SlideCue · 슬라이드별 시간과 대본을 함께 연습하는 발표 연습",
  description:
    "발표 PDF와 대본을 올리고 소리 내어 연습하세요. 슬라이드마다 걸린 시간을 회차별로 비교하고, 말하는 구절을 대본에서 따라가며, 실제로 말한 표현으로 대본을 다듬어요. 로그인 없이 브라우저에서 바로.",
  alternates: { canonical: "/" },
};

// A small, believable three-slide example used throughout the page.
const TIMES = [
  { title: "고객 문제", before: "1분 12초", after: "54초" },
  { title: "해결책", before: "48초", after: "46초" },
  { title: "시장 규모", before: "1분 05초", after: "58초" },
];

export default function Home() {
  return (
    <PublicShell>
      <main>
        {/* Hero: the headline is a line of script, and the tracking line runs under it once, like speech. */}
        <section className={`${styles.wrap} ${styles.hero}`}>
          <h1 className={styles.heroTitle}>
            <span className={styles.spoken}>어느 장이 길었는지, 어디까지 말했는지 바로 보여요</span>
            <span className={styles.heroStar} aria-hidden="true">
              ✱
            </span>
          </h1>
          <p className={styles.heroText}>
            발표 PDF에 대본을 붙이고 소리 내어 연습하세요. 슬라이드마다 걸린 시간이 남고, 말하는 구절을 대본에서
            따라가요.
          </p>
          <div className={styles.actions}>
            <Link href="/app" className={styles.primary}>
              내 자료로 연습하기
            </Link>
            <Link href="/guides/presentation-rehearsal" className={styles.textLink}>
              사용 가이드 보기
            </Link>
          </div>
          <p className={styles.fine}>로그인 없이, 노트북과 아이패드의 Chrome에서 쓸 수 있어요.</p>
        </section>

        {/* The product, once: slide on the left, script with the marker on the right */}
        <section className={styles.wrap} aria-label="연습 화면">
          <figure className={styles.frame}>
            <div className={styles.frameBar} aria-hidden="true">
              <span className={styles.recDot} />
              <span>연습 중</span>
              <strong>02:58</strong>
              <span className={styles.frameSep} />
              <span>슬라이드</span>
              <strong>00:41</strong>
            </div>
            <div className={styles.frameBody}>
              <div className={styles.frameSlide} aria-hidden="true">
                <div className={styles.slideFace}>
                  <span className={styles.frameSlideTitle}>시장 규모</span>
                  <span className={styles.frameSlideBig}>40만 명</span>
                  <span className={styles.frameSlideNote}>국내 취업 준비생</span>
                </div>
              </div>
              <div className={styles.frameScript}>
                <p className={styles.scriptMuted}>3 · 시장 규모</p>
                <p className={styles.scriptText}>
                  국내 취업 준비생은 약 40만 명입니다.{" "}
                  <span className={styles.scriptNow}>
                    <span className={styles.scriptTrail}>이 중 해외 지원을</span> 준비하는 비율은
                    <span className={styles.scriptStar} aria-hidden="true">
                      ✱
                    </span>
                  </span>{" "}
                  해마다 늘고 있습니다.
                </p>
              </div>
            </div>
            <figcaption className={styles.frameCaption}>
              말하는 대로 민트색 선이 대본을 따라가요. 청중을 보다 돌아와도 어디까지 말했는지 바로 찾을 수 있어요.
            </figcaption>
          </figure>
        </section>

        {/* Three things it does: wide rows, each with its own small example */}
        <section className={`${styles.wrap} ${styles.rows}`}>
          <div className={styles.row}>
            <h2 className={styles.rowTitle}>장마다 걸린 시간</h2>
            <div className={styles.rowBody}>
              <p className={styles.rowText}>
                시작 버튼 하나로 전체 시간과 슬라이드별 시간을 함께 재요. 회차를 거듭하며 어느 장의 설명을 줄여야
                하는지 바로 보여요. 팀 발표라면 파트별 목표 시간도 정할 수 있어요.
              </p>
              <table className={styles.times}>
                <thead>
                  <tr>
                    <th scope="col">슬라이드</th>
                    <th scope="col">1회차</th>
                    <th scope="col">2회차</th>
                  </tr>
                </thead>
                <tbody>
                  {TIMES.map((t) => (
                    <tr key={t.title}>
                      <th scope="row">{t.title}</th>
                      <td>{t.before}</td>
                      <td className={styles.timeNew}>{t.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.row}>
            <h2 className={styles.rowTitle}>말하는 대로 따라가는 대본</h2>
            <div className={styles.rowBody}>
              <p className={styles.rowText}>
                말투가 대본과 조금 달라도 따라가요. 자동 넘김을 켜면 장의 마지막 문장을 말할 때 다음 슬라이드로
                넘어가요. 프로젝터를 연결하면 슬라이드만 프로젝터에 띄우고, 대본은 노트북에만 보여요.
              </p>
              <p className={styles.example}>
                <span className={styles.exampleLabel}>대본</span>
                <span className={styles.exampleScript}>지금부터 시작하겠습니다.</span>
                <span className={styles.exampleLabel}>말한 것</span>
                <span className={styles.exampleScript}>지금부터 시작할게요.</span>
              </p>
            </div>
          </div>

          <div className={styles.row}>
            <h2 className={styles.rowTitle}>말한 대로 다듬는 대본</h2>
            <div className={styles.rowBody}>
              <p className={styles.rowText}>
                연습이 끝나면 대본과 실제로 말한 내용을 문장마다 나란히 보여줘요. 더 자연스럽게 나온 문장만 골라
                대본에 반영하고, 지난 연습은 그때 대본 그대로 남아요.
              </p>
              <p className={styles.example}>
                <span className={styles.exampleLabel}>전</span>
                <span className={`${styles.exampleScript} ${styles.exampleOld}`}>
                  경험을 몇 줄 메모하는 것만으로 이력서를 만들 수 있습니다.
                </span>
                <span className={styles.exampleLabel}>후</span>
                <span className={styles.exampleScript}>경험을 몇 줄만 적으면 이력서를 만들어 드려요.</span>
              </p>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.closing}`}>
          <h2 className={styles.closingTitle}>자료는 이 브라우저에만 저장돼요</h2>
          <p className={styles.closingText}>
            PDF와 대본, 연습 기록은 서버로 보내지 않아요. 음성도 기기 안에서만 인식해요.
          </p>
          <Link href="/app" className={styles.primary}>
            내 자료로 연습하기
          </Link>
        </section>
      </main>
    </PublicShell>
  );
}

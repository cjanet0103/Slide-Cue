import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public/PublicShell";
import styles from "@/components/public/Public.module.css";
import { START_PATH } from "@/lib/site";

export const metadata: Metadata = {
  title: "발표 연습 방법: 슬라이드별 시간 재기부터 대본 다듬기까지 · SlideCue",
  description:
    "발표 PDF와 대본 준비, 슬라이드별 시간 재며 연습하기, 말하는 구절 따라가기, 실제로 말한 표현으로 대본 다듬기, 프로젝터 발표까지 SlideCue로 발표를 연습하는 순서를 안내합니다.",
  alternates: { canonical: "/guides/presentation-rehearsal" },
};

const STEPS = [
  {
    title: "발표 PDF를 올리고 제목·발표 상황을 적어요",
    body: "내 발표에서 새로 만들기를 누르고 PDF 올리기를 고르세요. 첫 발표는 로그인 없이 올리고, 두 번째부터는 구글로 로그인해요. 수업, 공모전, 투자 같은 발표 상황과 발표 시기, 목표 시간도 함께 적어 둘 수 있어요. 발표가 많아지면 폴더로 묶어요. 파일은 이 브라우저 안에만 저장돼요.",
  },
  {
    title: "슬라이드마다 대본을 붙여요",
    body: "슬라이드 카드마다 대본을 적거나, 전체 대본을 한 번에 붙여 넣으면 슬라이드 번호나 내용을 보고 장별로 나눠 줘요. 나눈 결과가 마음에 들지 않으면 바로 되돌릴 수 있어요. 줄을 바꾸면 그 자리에서 구절이 나뉘어요.",
  },
  {
    title: "발표 시간을 정해요 (선택)",
    body: "위쪽의 발표 시간 설정에서 목표 시간을 정해요. 연습하는 동안 지금 시간과 목표 시간이 위쪽에 나란히 보여요.",
  },
  {
    title: "오른쪽 아래 마이크 버튼으로 연습을 시작해요",
    body: "첫 슬라이드나 지금 보는 슬라이드부터 시작할 수 있어요. 방향키나 발표용 리모컨으로 장을 넘기고, P 키로 잠시 멈춰요. 종료를 누르면 끝내기 전에 한 번 더 물어봐요. 멈춘 시간은 빼고, 말없이 생각한 시간은 그대로 기록해요.",
  },
  {
    title: "대본 따라가기와 자동 넘김을 써 봐요",
    body: "대본 따라가기를 켜면 말하는 구절에 표시가 따라가요. 말소리는 기기 안에서 인식하고, 처음 한 번 음성 인식 파일을 설치해야 해요. 장의 마지막 구절을 말하면 다음 슬라이드로 저절로 넘어가고, 자동 넘김을 끌 수도 있어요. 언제든 직접 넘기거나 구절을 눌러 위치를 바로잡을 수 있어요.",
  },
  {
    title: "연습 기록에서 길어진 장을 찾아요",
    body: "연습을 마치면 회차마다 전체 시간과 슬라이드별 시간이 남아요. 다른 장보다 천천히 말해서 오래 걸린 장도 알려 줘요. 회차마다 메모를 남겨 두세요.",
  },
  {
    title: "실제로 말한 표현으로 대본을 다듬어요",
    body: "연습 기록에서 슬라이드의 말한 내용을 열면 대본과 실제로 말한 내용이 문장별로 나란히 보여요. 잘못 받아 적힌 단어는 고친 뒤, 원하는 문장만 대본에 반영하세요. 다음 연습부터 고친 대본을 쓰고, 지난 회차는 그때 대본 그대로 남아요.",
  },
  {
    title: "발표 당일에는 프로젝터에 슬라이드만 띄워요",
    body: "노트북에 프로젝터를 확장 화면으로 연결하고 시작 메뉴에서 프로젝터에 슬라이드 띄우기를 켜세요. 프로젝터에는 슬라이드만, 노트북에는 대본과 시간이 보여요. 프로젝터 화면을 한 번 클릭하면 전체 화면이 돼요. 이렇게 한 발표는 연습 기록에 남지 않아요.",
  },
];

const FAQ = [
  { q: "무료인가요?", a: "네, 발표 연습은 무료예요. AI 대본 피드백도 한 번은 무료로 받을 수 있어요." },
  { q: "로그인해야 하나요?", a: "예시와 첫 발표는 로그인 없이 쓸 수 있어요. 발표를 더 올리거나 AI 피드백을 받을 때 구글 계정으로 로그인해요." },
  {
    q: "어떤 기기에서 쓸 수 있나요?",
    a: "노트북과 아이패드(가로·세로)에서 쓸 수 있어요. 대본 따라가기는 노트북의 최신 Chrome을 권장해요. 아이패드에서는 직접 넘기며 연습해요. 스마트폰은 지원하지 않아요.",
  },
  {
    q: "녹음이나 대본이 서버로 전송되나요?",
    a: "PDF, 대본, 연습 기록은 지금 쓰는 브라우저에만 저장돼요. 그래서 다른 브라우저나 기기에서는 같은 발표가 보이지 않아요. 말소리는 기기 안에서 인식하고, 서버로 보내거나 저장하지 않아요. 대본은 AI 피드백을 받겠다고 동의했을 때만 분석을 위해 보내요.",
  },
  {
    q: "프로젝터가 화면 복제로만 연결돼요.",
    a: "복제 화면에서는 대본도 청중에게 보이므로, 디스플레이 설정에서 확장으로 바꿔 주세요(윈도우는 Win + P → 확장). 확장할 수 없다면 프로젝터용 기기에서 PDF를 따로 열고, 이 화면은 대본 보기로만 쓰세요.",
  },
];

export default function GuidePage() {
  return (
    <PublicShell>
      <main className={styles.article}>
        <header className={styles.articleHead}>
          <h1 className={styles.articleTitle}>슬라이드별 시간 재기부터 대본 다듬기까지, 발표 연습하는 방법</h1>
          <p className={styles.articleLead}>
            발표 PDF와 대본으로 소리 내어 연습하고, 장마다 걸린 시간과 실제로 말한 표현을 다음 연습에 반영하는
            순서예요.
          </p>
        </header>

        <ol className={styles.guideSteps}>
          {STEPS.map((s) => (
            <li key={s.title} className={styles.guideStep}>
              <h2 className={styles.guideStepTitle}>{s.title}</h2>
              <p className={styles.guideStepText}>{s.body}</p>
            </li>
          ))}
        </ol>

        <section aria-labelledby="faq">
          <h2 id="faq" className={styles.faqTitle}>
            자주 묻는 질문
          </h2>
          <dl className={styles.faq}>
            {FAQ.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <dt>{f.q}</dt>
                <dd>{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <p>
          <Link href={START_PATH} className={styles.primary}>
            내 자료로 연습하기
          </Link>
        </p>
      </main>
    </PublicShell>
  );
}

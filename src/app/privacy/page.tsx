import type { Metadata } from "next";
import { LegalPage } from "@/components/public/LegalPage";
import { FEEDBACK_READY } from "@/lib/feedback";
import { CONTACT_EMAIL, OPERATOR } from "@/lib/site";

export const metadata: Metadata = {
  title: "개인정보 처리방침 · SlideCue",
  description: "SlideCue가 받는 개인정보와 보관 기간, 맡기는 곳, 지우는 방법을 안내합니다.",
  alternates: { canonical: "/privacy" },
};

const ITEMS = [
  {
    title: "받는 정보와 쓰는 곳",
    body: "구글로 로그인하면 이메일, 이름, 구글 계정 번호를 받아요. 로그인한 사람을 알아보고 문의에 답하는 데만 써요. 프로필 사진과 구글 접근 키는 저장하지 않아요. 로그인하지 않으면 받지 않아요.",
  },
  {
    title: "서버로 보내지 않는 정보",
    body: `발표 PDF, 대본, 인식한 말, 연습 기록은 지금 쓰는 브라우저에만 저장돼요.${FEEDBACK_READY ? " 대본은 AI 피드백을 받을 때만 밖으로 보내요." : ""} 브라우저의 사이트 데이터를 지우면 함께 사라져요. 말소리는 기기 안에서 인식하고 저장하지 않아요.`,
  },
  {
    title: "보관 기간",
    body: "탈퇴할 때까지 보관하고, 탈퇴하면 바로 지워요. 저장소의 복구용 기록에는 잠시 남았다가 자동으로 사라져요. 법에서 따로 보관하라고 정한 정보는 그 기간 동안만 보관해요.",
  },
  {
    title: "맡기는 곳과 해외 보관",
    body: "사이트 운영은 Vercel(미국), 회원 정보 저장은 Neon(싱가포르)에 맡겨요. 로그인할 때 위의 정보가 암호화된 통신으로 두 회사의 서버에 전달되고, 탈퇴할 때까지 보관돼요. 원하지 않으면 로그인하지 않으면 되고, 그때는 예시 발표만 쓸 수 있어요. 그 밖의 다른 곳에는 제공하지 않아요.",
  },
  // Told from the day it is sent, not before.
  ...(FEEDBACK_READY
    ? [
        {
          title: "AI 피드백을 받을 때",
          body: "대본, 심사 기준, 청중, 발표 상황과 시간을 Anthropic(미국)의 AI에 보내 분석해요. 심사 기준으로 넣은 캡처나 파일도 함께 보내요. 발표 PDF와 녹음, 이름과 이메일은 보내지 않아요. Anthropic은 이 내용을 AI 학습에 쓰지 않고 보통 30일 안에 지워요. 우리 서버는 내용을 전달만 하고 저장하지 않으며, 무료 횟수를 세려고 받은 날짜만 탈퇴할 때까지 보관해요. 원하지 않으면 AI 피드백을 받지 않으면 되고, 다른 기능은 그대로 쓸 수 있어요.",
        },
      ]
    : []),
  {
    title: "피드백을 남길 때",
    body: "피드백 남기기로 보낸 글과 첨부 파일, 직접 고른 발표의 이름을 이름, 이메일과 함께 받아요. 문제를 고치고 답하는 데만 쓰고, 회원 정보와 같은 곳(Neon, 싱가포르)에 탈퇴할 때까지 보관해요. 발표 PDF와 대본은 함께 보내지 않아요.",
  },
  {
    title: "쿠키와 접속 기록",
    body: "로그인을 유지하는 데 필요한 쿠키만 써요. 광고 쿠키는 쓰지 않아요. IP 주소 같은 접속 기록은 Vercel이 사이트를 운영하고 지키는 데 필요한 만큼 처리해요. 음성 인식 파일을 설치할 때는 브라우저나 Hugging Face에서 파일을 내려받아요.",
  },
  {
    title: "내 정보 보기와 지우기",
    body: "내 발표 왼쪽 아래의 내 이름을 누르면 로그아웃할 수 있고, 내 계정에서 탈퇴할 수 있어요. 내 정보를 보거나 고치고 싶을 때, 처리를 멈추고 싶을 때는 아래 이메일로 알려 주세요.",
  },
  {
    title: "만 14세 미만",
    body: "만 14세 미만은 가입할 수 없어요. 가입한 것을 알게 되면 바로 지워요.",
  },
  {
    title: "책임자와 문의",
    body: `개인정보 보호책임자: ${OPERATOR}, 이메일: ${CONTACT_EMAIL}. 도움이 더 필요하면 개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118)에 문의할 수 있어요.`,
  },
  {
    title: "바뀔 때",
    body: "내용이 바뀌면 시행하기 7일 전에 이 페이지에 알려요.",
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="개인정보 처리방침" lead={FEEDBACK_READY ? "로그인에 필요한 정보만 받고, 발표 자료는 저장하지 않아요." : "로그인에 필요한 정보만 받고, 발표 자료는 받지 않아요."} items={ITEMS} />
  );
}

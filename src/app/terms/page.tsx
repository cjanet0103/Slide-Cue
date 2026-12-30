import type { Metadata } from "next";
import { LegalPage } from "@/components/public/LegalPage";
import { CONTACT_EMAIL, OPERATOR } from "@/lib/site";

export const metadata: Metadata = {
  title: "이용약관 · SlideCue",
  description: "SlideCue를 쓸 때 서로 지킬 것을 안내합니다.",
  alternates: { canonical: "/terms" },
};

const ITEMS = [
  {
    title: "이 약관",
    body: `${OPERATOR}(이하 '운영자')가 제공하는 SlideCue를 쓸 때 적용돼요. 구글로 로그인하면 이 약관에 동의한 것으로 봐요. 만 14세 이상만 가입할 수 있어요.`,
  },
  {
    title: "제공하는 것",
    body: "발표 PDF와 대본으로 연습하고, 걸린 시간과 말한 내용을 확인하는 서비스예요. 발표 연습은 무료예요. 유료 기능이 생기면 가격과 환불 방법을 결제하기 전에 알려요.",
  },
  {
    title: "내 자료",
    body: "올린 자료와 대본의 권리는 모두 사용자에게 있어요. 자료는 지금 쓰는 브라우저에만 저장되므로 운영자가 볼 수도, 되살릴 수도 없어요. 중요한 자료는 원본을 따로 보관해 주세요.",
  },
  {
    title: "하지 말아야 할 것",
    body: "권리가 없는 자료를 쓰거나, 다른 사람의 계정을 쓰거나, 서비스가 제대로 돌아가지 않게 방해하면 안 돼요. 이런 일이 있으면 이용을 제한할 수 있어요.",
  },
  {
    title: "연습 결과",
    body: "음성 인식, 연습 결과, AI 피드백은 틀릴 수 있어요. 발표 준비에 참고하는 정보이고, 발표나 심사 결과를 보장하지 않아요.",
  },
  {
    title: "바뀌거나 멈출 때",
    body: "기능을 바꾸거나 서비스를 끝낼 때는 미리 알려요. 점검이나 장애로 잠시 멈출 수 있어요. 약관이 바뀌면 시행하기 7일 전에, 사용자에게 불리하면 30일 전에 이 페이지에 알려요.",
  },
  {
    title: "책임",
    body: "운영자의 고의나 과실로 생긴 손해는 관련 법에 따라 책임져요. 천재지변이나 사용자의 기기, 브라우저 때문에 생긴 문제는 책임지기 어려워요.",
  },
  {
    title: "그만두기와 문의",
    body: `내 발표 왼쪽 아래의 내 이름을 누르면 나오는 내 계정에서 언제든 탈퇴할 수 있어요. 문의: ${CONTACT_EMAIL}. 다툼이 생기면 대한민국 법을 따라요.`,
  },
];

export default function TermsPage() {
  return <LegalPage title="이용약관" lead="SlideCue를 쓸 때 서로 지킬 것을 적었어요." items={ITEMS} />;
}

/**
 * Made-up talks with a known answer, to measure how well a pasted script is divided (test data only).
 * Each slide: [text on the slide, what is said there].
 */
export const DECKS: Record<string, [string, string][]> = {
  // Dense slides, one cover line, a closing slide.
  "카페 창업": [
    ["동네 카페 빈자리 알림 서비스 자리있나 발표자 홍길동", "안녕하세요. 자리있나 발표를 맡은 홍길동입니다."],
    ["문제 카페에 갔는데 자리가 없다 헛걸음 평균 두 곳", "시험 기간에 카페에 갔다가 그냥 나온 적 있으시죠? 저희도 그랬습니다. 노트북을 들고 두세 곳을 돌아다닙니다. 헛걸음이 반복되면 결국 집으로 돌아갑니다."],
    ["해결 방법 빈자리를 지도에서 확인 사장님이 버튼 한 번", "그래서 지도에서 빈자리를 미리 볼 수 있게 했습니다. 사장님은 버튼 한 번만 누르면 됩니다."],
    ["시장 규모 대학가 카페 1인 이용 고객", "먼저 대학가 카페부터 시작합니다. 혼자 오래 머무는 손님이 많은 곳입니다. 이런 손님은 자리가 있는지를 가장 먼저 봅니다."],
    ["수익 모델 월 구독료 광고", "수익은 두 가지입니다. 카페가 내는 월 구독료와 동네 가게 광고입니다."],
    ["팀 소개 기획 개발 디자인", "저희 팀은 세 명입니다. 기획, 개발, 디자인을 한 명씩 맡고 있습니다."],
    ["감사합니다 Q&A", "들어 주셔서 감사합니다. 질문 받겠습니다."],
  ],
  // The same word on every slide; uneven lengths.
  "수면 연구": [
    ["대학생의 수면 시간과 집중력", "오늘은 대학생의 수면 시간과 집중력에 대해 발표하겠습니다."],
    ["연구 배경 수면 부족 대학생 과제 아르바이트", "대학생은 과제와 아르바이트 때문에 잠을 줄이곤 합니다. 수면이 부족하면 낮에 졸립니다. 그런데 집중력이 얼마나 떨어지는지는 잘 모릅니다. 저희는 이 점이 궁금했습니다. 그래서 직접 조사해 보기로 했습니다."],
    ["연구 방법 설문 조사 집중력 검사 2주", "방법은 두 가지입니다. 먼저 설문으로 수면 시간을 적게 했습니다. 그다음 매일 같은 시각에 집중력 검사를 했습니다. 이 과정을 2주 동안 반복했습니다."],
    ["연구 결과 수면 시간 그래프", "결과를 보겠습니다. 잠을 적게 잔 날에는 검사 점수가 낮았습니다."],
    ["한계점 표본 수 자기 보고", "한계도 있습니다. 참여한 사람이 많지 않았습니다. 그리고 수면 시간을 스스로 적었기 때문에 정확하지 않을 수 있습니다."],
    ["결론 잠이 먼저다", "정리하면 집중하고 싶을수록 먼저 자야 합니다. 이상으로 발표를 마치겠습니다."],
  ],
  // Little text on the slides (mostly pictures).
  "동아리 여행": [
    ["제주 봉사 여행", "안녕하세요, 봉사 동아리 회장입니다. 지난여름 제주에 다녀온 이야기를 들려드리겠습니다."],
    ["DAY 1", "첫날은 비가 많이 왔습니다. 비행기가 늦어져서 저녁에야 도착했습니다. 그래도 다 같이 고기 국수를 먹었습니다."],
    ["해변 청소", "둘째 날부터 본격적으로 움직였습니다. 해변에서 쓰레기를 주웠는데 생각보다 훨씬 많았습니다. 특히 낚시 도구가 많았습니다."],
    ["한 달 뒤", "한 달 뒤에 사진을 받았습니다. 해변이 다시 깨끗해져 있었습니다."],
    ["함께해요", "내년에도 갑니다. 관심 있는 분은 꼭 연락해 주세요. 감사합니다."],
  ],
  // Many slides, some with one sentence only.
  "앱 사용성": [
    ["배달 앱 주문 화면 개선 제안", "안녕하세요. 배달 앱의 주문 화면을 고친 과정을 소개합니다."],
    ["목차 문제 발견 인터뷰 개선안 테스트 결과", "순서는 이렇습니다."],
    ["문제 발견 장바구니에서 멈추는 사람들", "많은 사람이 장바구니에서 멈춥니다. 메뉴를 다 골랐는데도 주문을 끝내지 않습니다."],
    ["인터뷰 배달비를 마지막에 알게 된다", "이유를 묻기 위해 인터뷰를 했습니다. 가장 많이 나온 말은 배달비였습니다. 마지막 화면에서야 배달비를 알게 되어 당황했다는 겁니다."],
    ["개선안 1 배달비를 처음부터 표시", "첫 번째 개선안입니다. 가게 목록에서 배달비를 바로 보여 줍니다."],
    ["개선안 2 버튼 하나로 다시 주문", "두 번째는 다시 주문 버튼입니다. 지난번에 먹은 메뉴를 한 번에 담습니다. 자주 시키는 사람에게 편합니다."],
    ["테스트 다섯 명 과제 수행", "다섯 명에게 직접 써 보게 했습니다. 주문을 끝내는 과제를 주고 옆에서 지켜봤습니다."],
    ["결과 주문 완료 시간 단축", "모두가 주문을 끝냈습니다. 걸린 시간도 줄었습니다."],
    ["배운 점", "숨기지 않는 것이 가장 좋은 디자인이었습니다. 감사합니다."],
  ],
  // English.
  "Library app": [
    ["ShelfMate Find any book on campus", "Hi everyone. Today I want to show you ShelfMate."],
    ["Problem Students lose time searching shelves", "Finding a book in our library is harder than it should be. The catalog gives you a code. Then you walk between shelves and hope for the best."],
    ["Solution Indoor map with live location", "ShelfMate draws a line on an indoor map. You follow it and stop at the right shelf."],
    ["How it works Bluetooth beacons phone sensors", "It uses small Bluetooth beacons. Your phone hears them and works out where you are. No camera is needed."],
    ["Pilot Two floors one semester", "We tried it on two floors for one semester. Students told us they would use it again."],
    ["Next steps All campus libraries", "Next, we want to cover every library on campus. Thank you for listening."],
  ],
  // The slide wording and the spoken wording differ; one long slide.
  "환경 정책": [
    ["일회용 컵 보증금 제도의 효과", "일회용 컵 보증금 제도를 주제로 발표하겠습니다. 함께 조사한 조원은 네 명입니다."],
    ["제도의 개념 반납하면 환급", "이 제도는 간단합니다. 음료를 살 때 돈을 조금 더 냅니다. 컵을 돌려주면 그 돈을 다시 받습니다."],
    ["찬성 의견 재활용률 상승 길거리 쓰레기 감소", "찬성하는 쪽은 재활용이 늘어난다고 말합니다. 거리에 버려지는 컵도 줄어듭니다. 실제로 매장 주변이 깨끗해졌다는 이야기도 있습니다. 시민의 습관이 바뀌는 효과도 기대합니다. 컵을 물건으로 보게 된다는 겁니다."],
    ["반대 의견 점주 부담 보관 공간", "반대하는 쪽은 점주의 부담을 걱정합니다. 돌려받은 컵을 쌓아 둘 곳이 필요합니다."],
    ["우리 조의 제안 무인 회수기", "그래서 저희는 무인 회수기를 제안합니다. 지하철역처럼 사람이 많은 곳에 두면 점주의 일이 줄어듭니다."],
    ["참고 문헌", ""],
  ],
};

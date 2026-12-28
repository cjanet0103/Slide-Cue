# Slide-Cue
AI 발표 지원 및 실시간 음성 트래킹 기반 스크립트

- 실제 사이트: https://slidecue-tau.vercel.app
- 내 컴퓨터에서 볼 때: http://localhost:3000 (아래처럼 서버를 켠 동안만 열려요)

## 처음 실행하기

Node.js 20.9 이상이 필요해요.

```bash
git clone https://github.com/cjanet0103/Slide-Cue.git
cd Slide-Cue
npm install
npm run dev
```

올리기 전에는 `npm run typecheck`, `npm run lint`, `npm test`를 돌려요. 시험용 PDF는 `npm run gen:fixture`로 만들어요.

## 꼭 알아 둘 것

- **한국어 대본 따라가기는 컴퓨터용 Chrome 139 이상을 추천해요.** 처음 한 번 언어팩을 설치해야 해요. Edge에서는 음성 인식 파일(약 130MB)을 받아서 쓰고, 메모리를 많이 써서 느릴 수 있어요. 말소리는 컴퓨터 밖으로 나가지 않아요. 맥 사파리는 아직 확인 전이고, 아이패드에서는 직접 넘기며 연습해요. 영어는 컴퓨터용 Chrome 139 이상에서 언어팩을 설치하면 써요.
- **발표 자료는 브라우저 안에만 저장돼요.** 다른 브라우저, 다른 컴퓨터, 다른 주소(로컬과 실제 사이트)에서는 보이지 않아요.
- **PDF, 대본, 음성, 인식문은 브라우저 밖으로 보내지 않아요.** 클라우드 음성 인식으로 몰래 바꾸지 않아요.
- **GitHub에 올려도 자동으로 배포되지 않아요.** `main`에 합치기와 배포는 저장소 주인과 먼저 이야기해요.

## 읽을 문서

| 문서 | 내용 |
|---|---|
| [SlideCue_MVP_PRD.md](SlideCue_MVP_PRD.md) | 무엇을 만드는지. 기능 판단의 기준이에요 |
| [docs/ops/01-운영원칙.md](docs/ops/01-운영원칙.md) | 일하는 방식, 먼저 물어봐야 하는 일 |
| [docs/ops/02-디자인원칙.md](docs/ops/02-디자인원칙.md) | 색, 글꼴, 움직임, 문구 규칙 |
| [CLAUDE.md](CLAUDE.md) | 코드 구조와 지금까지 정한 것. Claude Code가 자동으로 읽어요 |
| [.claude/skills](.claude/skills) | Claude Code로 작업할 때 쓰는 점검 절차 |

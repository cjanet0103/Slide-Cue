---
name: slidecue-seo-check
description: SlideCue 공개 페이지(/, /guides/presentation-rehearsal)의 검색 노출 상태를 PRD §4.5 기준으로 점검한다. 공개 페이지를 바꾼 뒤, 배포 전후에 쓴다.
---

# 검색 노출 체크

기준: PRD §4.5 "검색 노출". 관련 코드: `src/lib/site.ts`, `src/app/layout.tsx`, `src/app/robots.ts`, `src/app/sitemap.ts`, 각 페이지의 `metadata`.

## 점검표
- [ ] 페이지마다 **고유한 한국어 제목·설명**(`<title>`, `meta description`)
- [ ] **대표 주소(canonical)** 가 운영 도메인 기준(`SITE_URL`)
- [ ] **자바스크립트 없이도** 제목·본문·가이드 링크가 첫 HTML에 있다 (`curl`로 받아 확인)
- [ ] `robots.txt`: 전체 허용 + 사이트맵 주소. `/app`은 robots로 막지 않는다
- [ ] `sitemap.xml`: 공개 페이지만(운영 도메인 주소)
- [ ] `/app`, `/app/audience`는 `noindex`
- [ ] 미리보기 배포(Vercel preview)는 `noindex`
- [ ] 소개 페이지 첫 로드에 PDF 엔진·음성 모델 요청 0개 (브라우저 리소스 목록으로 확인)
- [ ] 제목·설명 문구가 실제 기능과 맞다(과장 없음, `slidecue-plain-korean`)

## 확인 방법
```bash
# 개발 서버 또는 실제 사이트 주소로
curl -s <주소>/ | grep -o "<title>[^<]*</title>\|rel=\"canonical\" href=\"[^\"]*\""
curl -s <주소>/robots.txt
curl -s <주소>/sitemap.xml
curl -s <주소>/app | grep -o 'name="robots" content="[^"]*"'
```

## 결과 형식
```
항목별: 통과 / 문제(무엇·어디)
제안: 제목·설명 문구 수정안 (있으면)
```

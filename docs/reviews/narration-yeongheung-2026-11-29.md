# 낭독 시범 청취 기록: yeongheung (2026-11-29)

대상: `books/yeongheung-seaside.html`, 낭독 장면 14개(section#scene1~12 + article.field-card 2개), 음성 `audio/yeongheung/s00~s13.mp3`(MeloTTS 한국어 KR, A형 원본), 플레이어 1.2.2. 낭독 범위: 장 제목(h2)과 `.story p`. 책 제목(main 밖 히어로), 발견 노트, 전환 문구(.field-intro), 사진 출처는 낭독하지 않는다.

## 사람이 확인한 것 (사용자, 채팅 확정)
- 시범 공개 후 사용자가 "좋아 승인할게, 다음"이라고 답했다. 이 승인으로 `review_status`를 `approved`로 올리고 다음 책으로 넘어간다.

## 기록하지 못한 것 (요청했으나 답이 없었음)
- 전 장면(14개)을 모두 들었는지, 발음·호흡·장면 전환 간격에 이상이 없는지: "좋아"라는 전반적 평가만 있었다.
- 기기와 브라우저(안드로이드 Chrome·Samsung Internet 구분): 말씀이 없어 기록하지 못했다.
- 책 제목을 낭독하지 않은 것, field-card를 이어서 낭독한 것, 전환 문구가 낭독 없는 쪽으로 남는 것에 대한 의견: 별도 의견이 없었다(이의 없이 승인). 제목 낭독이 필요해지면 플레이어 확장이 필요하다.
- 장면별 점수·메모는 남기지 않았다.

## 자동 검증(사람의 청취와 별개)
`verify.py` 172개, 범용 브라우저 시험 71개(로컬·공개 URL), 단위 시험 통과. 숫자·영문 본문이 없어 발음 검수 기록은 비어 있다. 이 기록은 사용자의 승인이며 자동 검증으로 대체하지 않았다.

## 반영
- `audio/yeongheung/manifest.json`·책 HTML manifest: `review_status = approved`
- 기획안 §12, 도구 README 적용 현황

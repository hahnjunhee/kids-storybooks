# 《도서관에는 보물이 가득해!》 낭독 검수 기록

상태: **pilot_unlistened** (자동 검증 통과, 사용자 청취 승인 전). `approved` 아님.

## 자동 점검 결과 (2026-12-13)
- 합성: MeloTTS KR, 표지 제목 + 장면 1~12(13개 MP3), 음성 459.3초(7.7분), MP3 합계 3,592KB, 기본 재생 1.15배.
- `verify.py --allow-pilot --max-html-bytes 500000`: 162개 통과, 실패 0. 최종 HTML 488,461B.
- 브라우저 시험(`run-book-tests.sh`, 기준본 = 읽기 방식만 삽입한 판): 71개 통과, 실패 0.
- 음성 인식 대조(`asr_check.py`, faster-whisper small): 13개 장면 평균 유사도 0.963, 최저 0.937, 0.85 미만 없음. 인식기 오류가 섞일 수 있어 청취를 대체하지 않는다.
- 낭독 범위: 표지 h1 + 장면 12개 제목·본문. 표지 부제와 발견 노트 3개는 제외. 발음 치환·숫자·영문 없음.

## 합성 환경 차이 (재현·청취 시 참고)
- 이전 책들이 쓴 고정 커밋(`209145371…`)은 이 세션에서 GitHub 접근이 막혀 받을 수 없어, PyPI `melotts 0.1.1`(sdist에 `requirements.txt`가 없어 빈 파일로 보완)을 `--no-deps`로 설치했다. manifest의 `engine_commit`은 `unknown`.
- 이 판은 모델 파일을 S3 대신 Hugging Face `myshell-ai/MeloTTS-Korean`(manifest `model_version` 기록)에서 받도록 `download_utils.py`를 고쳐 썼다. 화자는 KR 그대로다.
- 영어 G2P(`g2p_en`)와 NLTK 영어 사전 다운로드가 막혀 영어 G2P를 빈 모듈로 대체하고 cmudict는 PyPI `cmudict`로 만들었다. 본문에 영문·숫자가 없어 한국어 합성 경로에는 쓰이지 않는다.
- 이전 책과 코드 커밋이 달라 음색·억양이 미세하게 다를 수 있다. 청취 때 확인이 필요하다.

## 미검증
- 사람이 전 장면을 듣는 검수(발음·호흡·장면 전환 간격). 승인 전에는 `approved`로 올리지 않는다.
- 안드로이드 Chrome·Samsung Internet 실기 재생.
- 삽화 REV03(S03·S07·S08·S09·S11·S12, 768×576 PNG 6장)을 반영해 HTML을 다시 조립했다. 낭독은 본문 해시 기준이라 음성은 재합성하지 않았고, 교체 후 verify 162개·브라우저 시험 71개를 다시 통과했다(최종 HTML 490,760B). S02는 교체본을 받지 못해 v2.3 이미지를 유지했다.

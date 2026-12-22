# 그림책 낭독 도구 (Phase 1: 전기뱀장어 시범)

통합 기획안 v1.1(`proposals/2026-11-28-narration-feature-proposal.md`)의 구현 도구다. 책 본문과 삽화는 바꾸지 않고, 사전 합성한 장면별 MP3를 재생하는 플레이어를 책 HTML에 추가한다.

## 결정 사항 (Phase 0)
- 음성: MeloTTS 한국어 KR 화자, A형(원본). 단위(제목·문단)별 합성 파일을 그대로 이어 붙이고 무음 다듬기·음량 조절은 기본 적용하지 않는다.
- 재생 속도: 기본 1.15배, 선택지 0.9 / 1.0 / 1.15 / 1.25 / 1.35배.
- 모든 음성에 "AI 음성" 표시. 라이선스 위험(학습 데이터·화자 출처 비공개)은 사용자가 수용(기획안 §9).

## 구성
- `player.js`, `player.css`: 공통 플레이어 단일 소스(파일 하나, 논리 둘). **기본 열람 모듈**(세로/페이지 넘김·스와이프·방향키)은 항상 동작하고, **낭독 모듈**은 음성이 있을 때만 활성이다. manifest 손상·버전 불일치·MP3 누락·본문 불일치·낭독 코드 예외가 나도 낭독 UI만 끄고 기본 열람은 유지한다(`data-narration=off`).
- `adapters/<book>.json`: 책별 어댑터. 장면 선택자, 제목·문단 선택자, 발음 치환, 오디오 위치. 낭독 범위는 `scope` 필드에 적는다.
- `common.py`: 본문 추출·정규화·해시 규칙(브라우저와 같은 규칙).
- `synth.py`: 장면별 합성(MeloTTS). 저장소 밖 클라우드 세션에서만 실행하고 결과 MP3와 `manifest.json`만 커밋한다. 변경된 장면만 다시 합성한다.
- `make_adapter.py`: 공통 열람 템플릿 규약을 따르는 작품에서 어댑터를 생성·갱신한다. 규약과 다른 기존 책은 `--cover-heading h2 --paragraphs ".lead,.prose p"`처럼 선택자를 지정한다(지정하지 않은 요소는 낭독하지 않으며 `scope`에 기록). 표지에 이야기가 있으면 `--cover-paragraphs`, 낭독하지 않는 마무리 블록은 `--exclude-class <class>`. 이미 있는 어댑터는 `--update` 없이는 덮어쓰지 않고, `--update`는 발음 치환(`pronunciation`)·발음 검수 기록(`pronunciation_review`)·`size_exception`·알 수 없는 키를 보존한다. 규약 밖 section은 조용히 건너뛰지 않고 오류로 멈춘다. 숫자·영문 단위는 `pending`으로 기록한다.
- `build.py`: 플레이어를 책 HTML에 삽입한다. 추가 전용이며 다시 실행해도 중복되지 않는다. `--modes-only`는 음성 없이 읽기 방식만 삽입한다(템플릿·음성 준비 전 책). `--refresh <HTML…>`은 이미 삽입된 책의 플레이어 코드(스타일·스크립트)만 새 소스로 바꾸고 manifest는 `player_version` 값만 갱신한다(본문·장면 시간·검수 상태 유지, 삽입 블록 밖이 바뀌면 멈춤).
- `verify.py`: 배포 전 자동 검증 게이트(실패 시 종료 코드 1). 발음 검수 기록(`approved`는 전부 `reviewed` 필요)과 `--max-html-bytes`(신규 작품은 500000, 플레이어 포함, `size_exception` 사유가 있으면 예외) 검사를 포함한다. `--modes-only <HTML>`은 읽기 방식만 삽입한 파일(템플릿)의 삽입 상태를 검사한다.
- `asr_check.py`: 보조 점검. 합성 음성을 음성 인식으로 받아 적어 원문과 비교한다. 사람의 청취를 대체하지 않는다.
- `survey.py` → `STRUCTURE_SURVEY.md`: 전체 책 HTML 구조 전수 조사.
- `tests/`: 브라우저 시험(Playwright)과 도구 단위 시험(`python tools/narration/tests/test_tools.py`). `run-tests.sh`는 전기뱀장어 전용(125개), **`run-book-tests.sh <어댑터> <기준 git 참조>`는 책별 범용 시험**이다. 범용 시험은 장면 수·id·음성 파일·제목을 책의 manifest와 DOM에서 읽으므로 책마다 코드를 바꾸지 않으며, 낭독 적용 전 원본(기준본)과 본문·삽화·기존 버튼·인쇄 쪽 수를 비교하고 장애 격리(manifest 손상·버전 불일치·MP3 404·재생 예외·오프라인)를 검증한다. 책 CSS에 `scroll-behavior:smooth`가 있으면 스크롤 애니메이션이 끝날 때까지 기다린다.

## 산출물
- `audio/<book>/sNN.mp3`: 장면별 MP3(mono, 64kbps, 44.1kHz). `audio/<book>/manifest.json`: 전체 해시를 담은 사이드카.
- 책 HTML 안 `<script type="application/json" id="narration-manifest">`: 플레이어가 읽는 요약(해시는 앞 16자). 필드: schema_version, player_version, book_id, scene_id, selector, heading_selector, paragraph_selectors, audio_url(`?v=`로 캐시 무효화), duration, paragraph_start_seconds, text_hash, synthesis_hash, audio_hash, engine, model_version, speaker, settings, review_status.
- `text_hash`: 표시 본문(제목+문단, 공백 정규화·NFC)의 SHA-256. `synthesis_hash`: 낭독 텍스트·발음 사전·엔진·모델·설정·후처리·MP3 설정. `audio_hash`: MP3 바이트.
- 플레이어는 실행 시 본문 해시를 다시 계산해 음성과 맞지 않는 장면은 건너뛴다(HTTPS 또는 localhost에서).
- 책 HTML에는 `<!--narration:style:begin-->…end-->`, `<!--narration:begin-->…<!--narration:end-->` 두 블록만 추가된다. 블록을 지우면 원본과 바이트 단위로 같다.

## 작품 상태와 검수 상태 (`review_status`)
작품 상태: **읽기 전용**(`none`, 사용자 승인하에 출시 가능) → **낭독 시범**(`pilot_unlistened`) → **낭독 완료**(`approved`). 읽기 전용 작품은 낭독이 준비되면 그 작품만 업데이트한다.
- `unreviewed`: 합성 직후. 배포 금지.
- `pilot_unlistened`: 자동 검증 통과, 전 장면 청취 전. `verify.py --allow-pilot`일 때만 시범 배포 허용.
- `approved`: 사용자가 전 장면을 듣고 승인. 일반 적용 가능. 전 장면 청취 기록을 `docs/reviews/narration-<slug>-<날짜>.md`에 남긴다(전기뱀장어 승인 기록 참고).

## 실행 순서 (저장소 루트, MeloTTS 가상환경 필요)
```
python tools/narration/synth.py  --adapter tools/narration/adapters/electric-eel.json --work <작업폴더>
python tools/narration/build.py  --adapter tools/narration/adapters/electric-eel.json --review-status pilot_unlistened
python tools/narration/verify.py --adapter tools/narration/adapters/electric-eel.json --baseline origin/main --allow-pilot
bash tools/narration/tests/run-tests.sh origin/main
```
요건: Python 3.10, beautifulsoup4, numpy, soundfile, ffmpeg, MeloTTS(합성 시), Node와 npx(terser 압축), Playwright(브라우저 시험). 합성 환경 설치 때 막혔던 지점은 `video-test/TTS_RESEARCH.md`에 있다. 합성에는 `HF_HUB_DISABLE_XET=1`이 필요했다.

## 알려진 한계
- 자동 검증과 브라우저 시험은 사람이 들은 검수가 아니다. 음질·발음·장면 전환 호흡은 사람이 들어야 한다.
- 잠금화면에서의 연속 낭독과 Media Session은 구현하지 않았다(Phase 3).
- 문단 강조: 플레이어 1.3.0부터 장면의 `paragraph_start_seconds`가 유효할 때만(문단 수와 같고, 오름차순이고, 음성 길이 안) 낭독 중인 문단을 강조한다. 시간 정보가 없거나 맞지 않으면 강조 없이 기존 낭독 그대로다.
- 읽던 위치: 플레이어 1.3.0부터 책 파일 이름별로 마지막 장면과 읽기 방식(세로/페이지)을 이 기기의 `localStorage`(`ksb-read:<파일명>`)에 저장하고 다시 열면 복원한다. 주소에 직접 앵커(`#…`)가 있으면 앵커가 우선이다. 같은 사이트의 다른 탭이나 도서관 팟캐스트가 재생을 시작하면 낭독을 일시정지한다.
- 발견 노트·학습 카드 낭독은 구현하지 않았다(본문과 구분한 선택 낭독, 후속).
- 이미 있는 기존 책 7권에는 적용하지 않았다(시범 승인 후 한 권씩). 책마다 구조가 달라 어댑터를 손으로 작성해야 한다(`STRUCTURE_SURVEY.md`).

## 규약 밖 책(어댑터 직접 작성)
`make_adapter.py`가 다루지 못하는 구조(장면 사이에 `article`이 끼는 등)는 어댑터 JSON을 직접 쓴다. 필수 필드는 `book_id`, `html`, `audio_dir`, `audio_url_prefix`, `container`, `sections`, `scope`, `scenes`(각 `scene_id`, `selector`, `heading`, `paragraphs`, `audio_file`)이며 `pronunciation`, `pronunciation_review`도 둔다. **`sections`에는 쪽으로 넘길 모든 요소의 선택자를 쓴다**(예: `main > section, main > article, main > .field-intro`). 빠뜨리면 페이지 모드에서 그 요소가 모든 쪽에 계속 보인다. 이 값은 빌드가 manifest JSON과 `<script>` 태그 속성(`data-sections`)에 함께 넣어, JSON이 손상돼도 쪽 선택자가 유지된다. 숫자·영문 본문은 `pronunciation_review`에 pending으로 직접 기록한다(`make_adapter.FLAG_RE`, `unit_hash` 참고).

## 신규 작품 절차 (템플릿 규약을 따르는 책)
1. `templates/storybook.html`을 복사해 `books/<slug>.html`을 만들고 장면·본문·삽화를 채운다. 규약: `main > section#scene0, scene1, …`, 표지 `h1`, 나머지 `h2` + `.story p`, 발견 노트는 `section.activity`.
2. 어댑터 생성: `python tools/narration/make_adapter.py --html books/<slug>.html --book-id <slug> --out tools/narration/adapters/<slug>.json` (경고가 나온 숫자·영문 문장은 어댑터의 `pronunciation`에 치환을 추가하고 `pronunciation_review`는 사람이 들은 뒤 `reviewed`로). 본문을 고친 뒤 다시 만들 때는 같은 명령에 `--update`.
3. 음성이 아직 없으면 `build.py --modes-only --html books/<slug>.html`로 읽기 방식만 삽입한다(템플릿에는 이미 들어 있음).
4. 낭독 포함 출시: 위 "실행 순서"(합성 → 삽입 → 검증 → 브라우저 시험)를 따르고 전 장면을 들어 `review_status`를 `approved`로 올린다. 신규 작품은 `verify.py ... --max-html-bytes 500000`으로 용량 목표(플레이어 포함, MP3 제외)를 확인하고, 초과가 불가피하면 어댑터 `size_exception`에 사유를 적고 사용자 승인을 받는다.
5. 템플릿에는 플레이어가 삽입돼 있다. `player.js`를 고치면 `build.py --modes-only --html templates/storybook.html --book-id template`로 다시 삽입하고 `verify.py --modes-only templates/storybook.html`로 확인한다.

## 적용 현황 (기존 8권)
| 책 | 상태 | 비고 |
|---|---|---|
| electric-eel | 낭독 완료(`approved`) | 2026-11-28 사용자 전 장면 청취 승인 |
| sea-otter | 낭독 완료(`approved`) | 2026-11-28 사용자 승인(전 장면 청취 여부·기기는 기록 없음, `docs/reviews/narration-sea-otter-2026-11-28.md`). 어댑터 `--cover-heading h2 --paragraphs ".lead,.prose p"`. 과학 돋보기(aside)·탐구 노트(section.activity)는 낭독 제외 |
| lulu-friends | 낭독 완료(`approved`) | 2026-11-28 사용자 승인("좋아 잘 작동해, 승인", 전 장면 청취 여부·기기는 기록 없음, `docs/reviews/narration-lulu-friends-2026-11-28.md`). 어댑터 `--cover-heading h2 --paragraphs ".prose p" --cover-paragraphs ".prose p" --exclude-class closing`. 표지에도 이야기 본문이 있어 낭독하고 마무리 대화 카드(section.closing)는 제외. 장면당 한 문단(약 300자), 음성 11분 |
| yeongheung | 낭독 완료(`approved`) | 2026-11-29 사용자 승인("좋아 승인할게", 전 장면 청취 여부·기기·제목 미낭독 의견은 기록 없음, `docs/reviews/narration-yeongheung-2026-11-29.md`). **어댑터를 직접 작성**(make_adapter 규약 밖): 장면 14개 = section#scene1~12 + article.field-card 2개(짱뚱어·게 관찰 이야기)를 문서 순서대로. 쪽 선택자 `main > section, main > article, main > .field-intro`. 제목(h1)은 `main` 밖 히어로 영역이라 낭독하지 않음(scene0 없음). 발견 노트(aside)·전환 문구(.field-intro, 낭독 없는 쪽)·사진 출처(.field-credit)는 제외. 음성 11.9분 |
| lua-cold-tree | 낭독 완료(`approved`) | 2026-12-12 사용자 승인("잘들려, 배포까지 진행해", 전 장면 청취 여부·기기는 기록 없음, `docs/reviews/narration-lua-cold-tree-2026-12-12.md`). 어댑터 `lua-cold-tree.json`, 표지 h1 + 장면 14개, 발견 노트·독후활동 낭독 제외. 음성 7.1분 |
| momo-colors | 낭독 완료(`approved`) | 2026-12-13 사용자 승인("음원 들어봤어, 승인해서 낭독 켜줘", 전 장면 청취 여부·기기는 기록 없음, `docs/reviews/narration-momo-colors-2026-12-13.md`). 어댑터 `momo-colors.json`, 표지 h1 + 장면 12개, 발견 노트 낭독 제외. 음성 6.9분 |
| library-treasures | 낭독 완료(`approved`) | 2026-12-13 사용자 승인("전 장면 들어봤어, 낭독 승인해", 청취 기기는 기록 없음, `docs/reviews/narration-library-treasures-2026-12-13.md`). 어댑터 `library-treasures.json`, 표지 h1 + 장면 12개, 표지 부제·발견 노트 3편 낭독 제외. 음성 7.7분. 합성 환경이 이전 책과 달라(`engine_commit: unknown`) 검수 기록에 남김 |
| craft-museum | 낭독 시범(`pilot_unlistened`) | **어댑터를 직접 작성**: 장면 id가 없어 `main > section:nth-of-type(N)` 순번 선택자로 연결(scene1~12). 장 제목 `h2` + `.body p`. 책 제목(h1)은 `main` 밖 머리말이라 낭독하지 않음. "발견 노트 · …" 제목의 3개 장(3·5·11장)은 일반 이야기 장면이라 낭독. 음성 7.4분. 청취 승인 대기 |
| dinosaur, blood-friends, lua-pink-bicycle | 미적용 | 구조 조사 `STRUCTURE_SURVEY.md`. 한 권씩 어댑터 작성 → 합성 → 검증 → 공개 → 사용자 청취 승인 |

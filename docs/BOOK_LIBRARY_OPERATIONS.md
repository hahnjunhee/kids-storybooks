# 그림책 도서관 운영 가이드

## 운영 원칙
- 공개 저장소 `kids-storybooks`를 GitHub Pages로 배포한다.
- 책장·문서·본문·파일명·메타데이터에 실제 아동 이름을 사용하지 않는다.
- 기본 별칭은 **루아**, 에피소드별 변경 또는 이름 생략 가능하다.
- 기존 원고와 삽화는 필요한 식별정보 정리 외에는 임의로 변경하지 않는다.
- 제작 세부 기준은 [가이드라인 v3.1](STORYBOOK_GUIDELINES.md)을 따른다.

## 저장소 구조
```text
index.html
books/lulu-friends.html
books/sea-otter.html
books/yeongheung-seaside.html
books/craft-museum-gardener.html
books/korean-dinosaur-storybook.html
books/korean-electric-eel-storybook.html
assets/cover-*.webp, cover-yeongheung.svg
docs/STORYBOOK_GUIDELINES.md
docs/ILLUSTRATION_STYLE_GUIDE_V2.3.md
docs/BOOK_LIBRARY_OPERATIONS.md
templates/storybook.html
audio/<slug>/sNN.mp3
tools/narration/
```

## 새 그림책 등록
1. 원고·별칭·장면·파일명을 확정한다.
2. 기본 배포는 Base64 이미지 내장 **단일 HTML**이며 `books/`에 저장한다. 이미지 분리형은 작품별 선택사항이다.
3. 표지와 공통 자산은 `assets/`에 저장한다. 원본 고해상도·비공개 캐릭터 시트는 공개 저장소에 넣지 않는다.
4. `books.json`에 책 항목(제목·소개·시리즈·권수·표지·태그·링크)을 한 줄 추가한다. `index.html`은 수정하지 않는다. 표지는 `assets/cover-*.webp`(base64 인라인 금지).
5. 낭독 포함 작품은 [tools/narration/README.md](../tools/narration/README.md)의 순서(어댑터 생성 → 합성 → 삽입 → 검증 → 전 장면 청취)를 따르고 `audio/<slug>/`를 함께 커밋한다. 음성 준비 전에는 읽기 방식만 삽입한다.
6. 이름 노출·이미지 누락·모바일·PC·글자 크기·인쇄·링크를 검증한다.
7. 공개 GitHub Pages URL(낭독 포함 작품은 음성 파일 접근 포함)의 실제 작동 여부를 확인한다. 확인하지 못하면 미검증으로 보고한다.

## 도서관 화면과 팟캐스트 (예외)
- `index.html` 하단 메뉴는 **홈 | 동화 | 팟캐스트 | 검색** 4개로 고정한다. 콘텐츠가 늘어도 메뉴를 늘리지 않는다. 홈(이어듣기·이어보기·최근 동화 4권)·동화(기존 책장)·팟캐스트(작품군 → 시즌 → 회차)·검색(동화 제목+팟캐스트 시리즈·회차 제목)은 모두 `books.json`과 아래 두 `episodes.json`을 읽어 그린다. 새 그림책·새 회차 등록 때 `index.html`은 수정하지 않는다는 위 규칙을 그대로 따른다.
- 기존 주소 호환: `#myth`는 그리스 신화를 마지막에 고른 시즌(없으면 듣던 시즌, 시즌 1)으로, `#folktales`는 세계 옛이야기 시즌 1로, `#podcast`는 모두 접힌 팟캐스트 탭으로 열고, `#friendship`·`#habit`·`#feelings`·`#science`는 동화 탭의 주제 필터로 연다.
- 팟캐스트 작품군은 **그리스 신화 / 세계 옛이야기 / 옛날옛날 이야기 / 별자리 이야기 / 호기심 탐험대** 5행이다. 시즌이 둘 이상이면 시즌 단추로 한 시즌씩 보여 준다. 연속재생은 같은 작품군 안에서 시즌을 넘어 이어지고 다른 작품군으로는 넘어가지 않는다. 신화의 새 시즌은 id로 자동 등록되지만, 세계·별자리의 시즌 3부터는 `index.html`의 `SERIES`에 한 줄을 더해야 한다. 공개 회차가 0편인 작품군은 '준비 중'으로 보이고 펼쳐지지 않는다.
- 신화 새 회차: `classical-mythology/episodes.json`에 항목 추가 → `classical-mythology/audio/<id>.opus`, `classical-mythology/scripts/<id>.md` 추가. 항목 필드는 id·num·title·desc·emoji·dur(초)·audio·script·notes(각색 노트). id는 `s<시즌>e<회차>` 형식이어야 하며 이 번호로 시즌1→시즌2 순서와 연속재생 순서가 정해진다(시즌 간 연속재생 허용).
- 세계 옛이야기 새 회차: `world-folktales/episodes.json`에 항목 추가 → `world-folktales/audio/<slug>.opus`, `world-folktales/scripts/<slug>.md` 추가. id는 `wf-` 접두어. **16화부터는 `"series": "folktales-2"`를 반드시 적는다.** `series`가 없는 행은 기존 1~15화만 옛이야기 1로 인정하고, 그 밖의 행은 목록에 나오지 않는다.
- 옛날옛날 이야기(우리나라 옛이야기) 새 회차: `korean-folktales/episodes.json`에 항목 추가 → `korean-folktales/audio/<slug>.opus`, `korean-folktales/scripts/<slug>.md` 추가. id는 `kf-` 접두어. 제작·검토 원본은 `hahnjunhee/my-claude`의 `podcasts/korean-folktales/`이며, 권리가 정리되고(저작권이 끝난 기준 판본, 또는 출처 표기를 붙인 한국민족문화대백과사전 공공누리 제1유형 본문) 공개 승인을 받은 회차만 넣는다. 백과사전을 쓴 회차는 `notes`와 대본 끝에 `출처: 「항목명」, ⓒ한국민족문화대백과사전`을 적는다. 권리 `미확인` 회차(현재 5화 삼년고개)는 넣지 않는다. 앨범 그림 `assets/podcast/album-korean-folktales.png`는 2026-12-23 임시 그림이다.
- 별빛 이야기(별자리 이야기) 새 회차: `starlight-stories/episodes.json`에 항목 추가 → `starlight-stories/audio/<slug>.opus`, `starlight-stories/scripts/<slug>.md` 추가. id는 `st-` 접두어. 시즌 2 회차는 `"series": "starlight-2"`를 적고 `num`은 시즌 안에서 1화부터 매긴다(`series`가 없는 행은 기존 시즌 1의 15편만 인정하며, 시즌 1에 새로 더할 때는 `"series": "starlight"`를 적는다). 제작·검토 원본은 `hahnjunhee/my-claude`의 `podcasts/starlight-stories/`이며, 공개 승인을 받은 회차만 넣는다. 제작 메모·부모용 참고 메모는 공개 대본에서 뺀다. 회차 표지는 `assets/starlight-stories/<slug>.webp`에 보관하고 공개 승인된 회차의 `cover` 및 `coverVersion`으로만 연결한다. 표지가 없는 회차는 이모지로 표시한다.
- 형식이 틀린 행(음원·대본 경로가 해당 폴더 밖, 중복 id, 같은 시즌의 중복 회차 번호, 모르는 `series`, 길이 없음)은 목록에 나오지 않고, 그 앞 회차에서 자동 다음 재생이 멈춘다. 공개 승인 전 회차를 JSON에 넣지 않는다.
- 음성은 Opus 32kbps(사용자 제작·등록), 파일당 25MB 미만. 마스터는 저장소에 넣지 않는다.
- 공개 범위: 아이용 각색본의 음성·대본만. 원문 번역은 넣지 않는다. 잠금화면 대표 그림은 저장소에 공개한 직접 제작 앨범 그림(`assets/podcast/album-*.png`)과 공개 회차 커버만 쓴다.
- 대본 머리말에 아이의 나이·생년월을 쓰지 않는다("만 4~5세용"처럼 범위로 쓴다). 대본의 TTS 표시(`<short pause>`, `<laugh>`, `<sigh>`)는 화면에서만 숨기거나 바꿔 보여 주며 원본 대본은 그대로 둔다.
- 진도·설정은 이 기기의 브라우저에만 저장된다. 기존 키(`gk-pos-*`, `gk-done-*`, `gk-ver-*`, `last`, `nar-rate`, 세션의 `library-v32`)는 그대로 쓰고, 새 키는 `ksb-` 접두어(`ksb-last-ep`, `ksb-last-stale`, `ksb-cont`, `ksb-timer`, `ksb-session`, `ksb-read:<책 파일명>`, `ksb-audio-owner`, `ksb-rate`, `ksb-ui-group`, `ksb-ui-season:<작품군>`, `ksb-ui-migrated`)를 쓴다.
- 팟캐스트 화면을 바꾸면 [tools/podcast-tests](../tools/podcast-tests/README.md)를 실행한다.
- 배포 후 공개 URL에서 네 탭 이동·음성 재생·대본 표시까지 확인한다. 확인하지 못하면 미검증으로 보고한다.

## 현재 수록
등록 권수·제목·링크의 정본은 [`books.json`](../books.json)이며(2026-12-23 기준 **14권**), 아래 표는 `books.json` 등록 순서를 옮긴 참고표다. 책을 추가하면 `books.json`을 먼저 갱신하고 이 표도 같은 PR에서 맞춘다.

| 시리즈 | 제목 | 파일 |
| --- | --- | --- |
| 루루의 반짝반짝 마음 | 루루야, 나도 같이 놀아도 돼? | `books/lulu-friends.html` |
| 반짝반짝 과학 생활 그림책 | 루아와 해달의 신비로운 바다숲 | `books/sea-otter.html` |
| 반짝반짝 과학 생활 그림책 | 반짝반짝 영흥도 바다 여행 | `books/yeongheung-seaside.html` |
| 반짝반짝 생활 그림책 | 꽃을 피우다, 정원사 | `books/craft-museum-gardener.html` |
| 반짝반짝 과학 생활 그림책 | 루아와 공룡이 남긴 비밀 (v1.5) | `books/korean-dinosaur-storybook.html` |
| 반짝반짝 과학 그림책 | 찌릿찌릿! 전기뱀장어의 비밀 (v1.0.1) | `books/korean-electric-eel-storybook.html` |
| 반짝반짝 과학 생활 그림책 | 혈액 속 친구들과의 하루 | `books/blood-friends-v2.0.html` |
| 반짝반짝 생활 그림책 | 루아의 반짝이는 분홍 자전거 | `books/lua-pink-bicycle.html` |
| 루아의 생활동화 | 꿈에서 만난 꼬마 루아 | `books/dream-mealtime.html` |
| 루아의 작은 과학 탐험 | 몸속 비밀 터널 | `books/body-secret-tunnel.html` |
| 루아의 크리스마스 | 루아와 세상에 하나뿐인 크리스마스 | `books/christmas-rua.html` |
| 루아의 작은 발견, 자라는 마음 | 나무야, 춥지 않아? | `books/lua-cold-tree.html` |
| 루아의 작은 발견, 자라는 마음 | 모모와 여러 빛깔의 친구들 | `books/momo-colors.html` |
| 루아의 크리스마스 | 도서관에는 보물이 가득해! | `books/library-treasures.html` |

공룡동화 `-v1.5.html`은 대표 파일과 내용이 동일한 보존본, `-v1.3.html`은 이전 버전이다. 책장 링크는 대표 파일만 사용한다.

## 변경 및 공개
- 작업을 시작하기 전에 `git fetch origin`으로 원격 `main`의 최신 커밋을 확인하고, 그 기준에서 작업 브랜치를 만든다. 로컬 클론의 오래된 상태를 최신 기준으로 오인하지 않는다.
- 큰 변경은 브랜치·PR을 권장한다. 사용자 승인 없는 공개 게시를 하지 않는다.
- 커밋에는 변경한 작품·장면·문서 범위를 적는다.
- 기존 URL을 이름 없는 경로로 바꾸면 과거 링크가 깨질 수 있다.
- 현재 파일 수정만으로 Git 과거 커밋·캐시의 이름 흔적은 지워지지 않는다.
- GitHub Pages: `main` / `/(root)`; 공개 주소 https://hahnjunhee.github.io/kids-storybooks/

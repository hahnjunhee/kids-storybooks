# 🦄 반짝반짝 그림책 도서관

GitHub Pages 기반 공개 정적 그림책 도서관입니다. 모바일에서 세로 스크롤로 읽는(신규 작품은 페이지 넘기기 선택 모드도 제공하는) 생활·과학 그림책을 제공합니다.

**공개 책장:** https://hahnjunhee.github.io/kids-storybooks/

## 현재 수록
- `books/lulu-friends.html` — 《루루야, 나도 같이 놀아도 돼?》
- `books/sea-otter.html` — 《루아와 해달의 신비로운 바다숲》
- `books/yeongheung-seaside.html` — 《반짝반짝 영흥도 바다 여행》
- `books/craft-museum-gardener.html` — 《꽃을 피우다, 정원사》
- `books/korean-dinosaur-storybook.html` — 《루아와 공룡이 남긴 비밀》 (현재 v1.5)

- `books/korean-electric-eel-storybook.html` — 《찌릿찌릿! 전기뱀장어의 비밀》 (v1.0.1)

## 제작·운영 기준
제작을 시작하거나 재개할 때는 `main`의 이 목록에서 적용할 가이드 원문을 연다. 버전은 파일명이 아니라 각 문서의 제목을 기준으로 확인한다. 가이드 경로 또는 버전 표기가 바뀌면 같은 PR에서 이 목록도 대조해 갱신한다.

- [그림책 제작 가이드라인 v4.0.1](docs/STORYBOOK_GUIDELINES.md) — 원작 보존, 별칭·개인정보, 캐릭터 일관성, HTML, 낭독(듣기), 압축, 품질 검증, 게시
- [이미지 스타일 가이드 v2.5](docs/ILLUSTRATION_STYLE_GUIDE_V2.3.md) — 삽화 유형·품질 기준 (파일명은 링크 호환성을 위해 유지)
- [생활동화 삽화 스타일 가이드 YEONGHEUNG-LIFE v1.1](docs/LIFE_ILLUSTRATION_STYLE_GUIDE_V1.md) — 신규 생활동화 A/B의 스타일 및 공개 참조 원본 경로
- [도서관 운영 가이드](docs/BOOK_LIBRARY_OPERATIONS.md) — 새 책 등록, 공개 경로, 배포 확인

주인공의 기본 별칭은 **루아**이며, 작품별로 바꾸거나 생략할 수 있습니다. 실제 아동 이름은 공개 콘텐츠에 사용하지 않습니다.

## 신화 듣기 탭
책장 상단의 [📚 그림책 | 🎧 신화 듣기] 탭 중 두 번째 탭이다. 《Greeking Out》(National Geographic Kids 팟캐스트)을 아이용(9분+)으로 다시 쓴 각색본의 음성과 대본을 제공한다.
- 목록: `classical-mythology/episodes.json` · 음성: `classical-mythology/audio/<id>.opus`(Opus 32kbps, 사용자 제작) · 대본: `classical-mythology/scripts/<id>.md`
- 공개하는 것은 아이용 9분+ 버전의 음성과 대본뿐이다. 원문 번역 대본은 이 저장소에 넣지 않는다(비공개 저장소에만 보관).
- 마스터 음성은 저장소에 넣지 않는다. 새 에피소드는 `classical-mythology/episodes.json`에 한 항목을 추가하고 음성·대본 파일을 넣는다.

## 호기심 탐험대 (듣기 탭 과학 시리즈)
목록 `curious-explorer/episodes.json` · 음성 `curious-explorer/audio/` · 대본 `curious-explorer/scripts/`. 원본은 비공개 저장소에서 관리하며 여기에는 공개용 음성과 대본만 둔다.

## 세계 옛이야기 탭
책장 상단의 세 번째 탭이다(`#folktales`). 세계 각 나라 옛이야기를 아이용으로 다시 쓴 각색본의 음성과 대본을 제공하며, 신화 듣기와 같은 플레이어를 쓴다.
- 목록: `world-folktales/episodes.json` · 음성: `world-folktales/audio/<slug>.opus` · 대본: `world-folktales/scripts/<slug>.md`
- 제작·검토 원본은 `hahnjunhee/my-claude`의 `podcasts/world-folktales/`에 있다. 이 저장소에는 확정된 아이용 음성·대본과 공개용 표지만 넣는다.
- 회차별 표지는 `world-folktales/covers/`의 세로형 WebP이다. 작은 국기 배지는 해당 이야기가 전해진 것으로 소개된 나라·지역의 현재 지리적 표시이며, 민담의 단일 기원이나 소유권을 뜻하지 않는다. 복수 전승권은 각각의 깃발, 특정 국가를 정하기 어려운 문화권은 지구본으로 표시했다. 깃발 이미지: [Flagpedia / Flagcdn](https://flagpedia.net/download/api).

## 옛날옛날 이야기 (듣기 탭 우리나라 옛이야기)
우리나라 옛이야기를 아이용으로 다시 쓴 각색본이다. 바탕 자료는 저작권이 끝난 옛 판본(1화·5~9화) 또는 한국민족문화대백과사전 본문(공공누리 제1유형, 2~4화)이며, 9화는 일본 이야기를 실은 1887년 영어 책을 바탕으로 배경을 우리나라 장터로 바꾼 각색이다. 백과사전을 쓴 회차는 `notes`와 대본 끝에 `출처: 「항목명」, ⓒ한국민족문화대백과사전`을 적는다.
- 목록: `korean-folktales/episodes.json` · 음성: `korean-folktales/audio/<slug>.opus` · 대본: `korean-folktales/scripts/<slug>.md`
- 제작·검토 원본은 `hahnjunhee/my-claude`의 `podcasts/korean-folktales/`에 있다. 앨범 그림은 임시 그림이다. 회차 표지는 `korean-folktales/covers/<slug>.webp`(864×1152)이며 1~4화만 있고, 나머지 회차는 이모지로 표시한다.

## 별자리 이야기 (듣기 탭)

기존 1~4화 음성은 제작 당시 시리즈명인 ‘별빛 이야기’로 소개하며, 사이트의 공식 표기와 신규 회차명은 ‘별자리 이야기’로 통일한다.
별자리에 얽힌 옛이야기를 아이용으로 새로 쓰고 밤하늘 관측 이야기를 더한 시리즈다. 시즌 1(황도·계절 별자리) 1~15화와 시즌 2 《우리 하늘의 별자리 이야기》 1~15화(북두칠성·삼태성·좀생이별·천랑성·남두육성·견우와 직녀·심수와 혜성가·노인성·문곡성과 강감찬·김유신의 연·사신과 스물여덟 수·오거성·천진성·말굽칠성·천상열차분야지도)를 앨범을 나눠 공개한다. 시즌 2 회차는 `episodes.json`에 `"series": "starlight-2"`를 적고 번호를 1화부터 매긴다.
- 목록: `starlight-stories/episodes.json` · 음성: `starlight-stories/audio/<slug>.opus` · 대본: `starlight-stories/scripts/<slug>.md`
- 제작·검토 원본은 `hahnjunhee/my-claude`의 `podcasts/starlight-stories/`에 있다. 회차 표지는 `assets/starlight-stories/`에 보관한다. 공개 1화(오리온)·2화(황소자리)·3화(큰개자리)·4화(쌍둥이자리)·5화(사자자리)·6화(북두칠성)·7화(처녀자리)·8화(전갈자리)·9화(궁수자리)·11화(물병자리)·12화(물고기자리)·13화(양자리)·14화(카시오페이아자리)·15화(페가수스자리)에 연결되어 있다. 7화의 천칭자리와 11화의 염소자리 표지는 함께 다루는 별자리의 별도 자산으로 보존하고, 게자리 표지도 예비로 보관한다. 표지가 없는 회차는 이모지로 보인다.

## GitHub Pages
`main` 브랜치 루트에서 공개합니다. 커밋 완료와 실제 공개 URL 작동 여부는 구분하여 확인합니다.

> 과거 Git 커밋·외부 캐시에는 이전 이름이 남아 있을 수 있습니다. 이력 재작성은 별도 작업입니다.

- [공통 열람 템플릿](templates/storybook.html) — 신규 작품용 구조 규약(읽기 방식과 낭독은 공통 플레이어가 삽입)
- [낭독 도구](tools/narration/README.md) — 장면별 MP3 합성·삽입·검증, 브라우저 시험

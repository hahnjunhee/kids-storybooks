# 팟캐스트 화면 시험

`index.html`의 작품군·시즌 탐색, 재생, 이어듣기, 뒤로가기, 타이머, 대본을 Chromium에서 확인한다. 기대값은 `episodes.json`에서 계산하므로 회차가 늘어도 고치지 않는다. 배포물에는 쓰이지 않는다.

```bash
# 처음 한 번(Playwright가 없을 때)
cd tools/podcast-tests && npm ci && npx playwright install chromium && cd ../..
# 전체, 또는 이름 일부로 골라서
bash tools/podcast-tests/run-tests.sh
bash tools/podcast-tests/run-tests.sh M05
```

시험이 길면 이름별로 나눠 동시에 돌려도 된다(각 시험은 서로 독립).

`VERBOSE=1`은 통과 항목까지, `PORT=`는 포트를 바꾼다.

## Android 실기기에서 후보 보기

공개 주소와 저장소(진도)가 분리된 `localhost`로 연다. 컴퓨터에 USB로 연결한 뒤:

```bash
node tools/narration/tests/serve.js "$PWD" 8765   # 범위 요청(206) 지원
adb reverse tcp:8765 tcp:8765
```

휴대폰 Chrome에서 `http://localhost:8765/kids-storybooks/index.html#myth`를 연다.

// 검토판 브라우저 점검. 저장소 루트에서:
//   python3 -m http.server 8799 --bind 127.0.0.1 &  (저장소 루트)
//   NODE_PATH=$(npm root -g) node review/body-secret-tunnel/visual-v2/check.js [출력폴더]
// 요건: Playwright. CHROME 환경변수로 실행 파일을 지정할 수 있다.
const { chromium } = require('playwright');
const fs = require('fs');
const crypto = require('crypto');

const URL = process.env.URL || 'http://127.0.0.1:8799/review/body-secret-tunnel/visual-v2/index.html';
const OUT = process.argv[2] || '/tmp/bst-review-out';
fs.mkdirSync(OUT, { recursive: true });
const VIEWS = [{ name: 'portrait', width: 390, height: 844 }, { name: 'landscape', width: 844, height: 390 }];
const MAPS = [4, 6, 8], LEGENDS = [5, 7, 9];
const results = []; let fail = 0;
const ok = (name, cond, info = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); if (!cond) fail++; };

async function measure(page, n) {
  return page.evaluate((n) => {
    const sec = document.querySelector('#scene' + (n - 1));
    const el = sec.querySelector('.imagine-map ol, .card-legend');
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
    const items = [...el.querySelectorAll('li')].map((li) => ({ ...box(li), fs: parseFloat(getComputedStyle(li).fontSize), sw: li.scrollWidth, cw: li.clientWidth }));
    let overlap = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5) overlap++;
    }
    const s = box(sec), e = box(el), ill = box(sec.querySelector('.illustration'));
    const shape = el.closest('.imagine-map') ? box(el.closest('.imagine-map')) : e;
    const visible = getComputedStyle(sec).display !== 'none' && e.w > 0 && e.h > 0;
    // 지도는 그림 위 별도 줄: 지도 상자 아래끝 <= 그림 윗끝
    const mapEl = sec.querySelector('.imagine-map'), img = sec.querySelector('.illustration img');
    const mapOverImg = mapEl ? box(mapEl).b <= box(img).y + 0.5 : null;
    // 범례 번호와 설명 첫 줄이 같은 줄
    const splitNum = [...el.querySelectorAll('.card-legend li')].filter((li) => {
      const n = li.querySelector('.num').getBoundingClientRect(), t = li.querySelector('.txt').getClientRects()[0];
      return Math.abs(n.top + n.height / 2 - (t.top + t.height / 2)) > 6;
    }).length;
    return {
      visible, overlap, mapOverImg, splitNum, minFs: Math.min(...items.map((i) => i.fs)),
      clipped: items.some((i) => i.sw > i.cw + 1) || e.x < s.x - 0.5 || e.r > s.r + 0.5 || e.b > s.b + 0.5 || e.r > innerWidth + 0.5,
      text: el.closest('figcaption, .imagine-map').innerText.replace(/\s+/g, ' ').trim(),
      current: (el.querySelector('[aria-current=step]') || {}).textContent || '',
      // 지도: 지도 상자의 위치·폭과 단계 줄(ol)의 크기. P08의 흐름 설명 줄은 단계 줄 아래에 덧붙는다.
      rel: { top: Math.round(shape.y - ill.y), left: Math.round(shape.x - ill.x), w: Math.round(shape.w), olTop: Math.round(e.y - shape.y), olH: Math.round(e.h) },
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  }, n);
}

async function setMode(page, mode) {
  await page.click(`.nar-bar [data-mode=${mode}]`);
  await page.waitForTimeout(150);
}
async function goPage(page, idx) { // 페이지 모드에서 idx(0부터)로 이동
  for (let k = 0; k < 15; k++) {
    const cur = await page.evaluate(() => parseInt(document.querySelector('.nar-count').textContent, 10) - 1);
    if (cur === idx) return;
    await page.click(`.nar-pager [data-p="${cur < idx ? 1 : -1}"]`);
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const errors = [];
  const texts = {};
  for (const v of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${v.name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${v.name}: ${m.text()}`); });
    const reqs = []; page.on('request', (r) => reqs.push(r.url()));
    await page.goto(URL, { waitUntil: 'load' });
    ok(`${v.name} 음성 요청 없음`, !reqs.some((u) => /\.mp3|audio\//.test(u)));
    ok(`${v.name} 듣기 버튼 숨김`, await page.evaluate(() => getComputedStyle(document.querySelector('.nar-play')).display === 'none'));

    for (const mode of ['scroll', 'page']) {
      await setMode(page, mode);
      const rels = {};
      for (const n of [...MAPS, ...LEGENDS]) {
        if (mode === 'page') await goPage(page, n - 1);
        await page.evaluate((n) => document.querySelector('#scene' + (n - 1)).scrollIntoView(), n);
        await page.waitForTimeout(80);
        const m = await measure(page, n);
        const tag = `${v.name}/${mode} P${String(n).padStart(2, '0')}`;
        ok(`${tag} 보임`, m.visible);
        ok(`${tag} 겹침 없음`, m.overlap === 0, `겹친 쌍 ${m.overlap}`);
        ok(`${tag} 잘림·가로 넘침 없음`, !m.clipped && m.overflowX <= 0, `overflowX ${m.overflowX}`);
        ok(`${tag} 글자 15px 이상`, m.minFs >= 15, `최소 ${m.minFs}px`);
        if (MAPS.includes(n)) ok(`${tag} 지도가 그림 위 별도 줄(그림 비겹침)`, m.mapOverImg === true);
        else ok(`${tag} 범례 번호·설명 같은 줄`, m.splitNum === 0, `떨어진 항목 ${m.splitNum}`);
        if (MAPS.includes(n)) {
          ok(`${tag} 현재 위치 글자`, m.text.includes('지금 여기') && m.current.includes(n === 4 ? '출발' : '이관 입구'), m.current);
          rels[n] = m.rel;
        }
        (texts[n] ||= new Set()).add(m.text);
        if (v.name === 'portrait' && mode === 'scroll') {
          const el = await page.$(`#scene${n - 1} ${MAPS.includes(n) ? '.illustration' : 'figure'}`);
          await el.screenshot({ path: `${OUT}/390-P${String(n).padStart(2, '0')}.png` });
        }
        if (v.name === 'landscape' && mode === 'page' && (n === 4 || n === 6 || n === 9)) {
          await page.screenshot({ path: `${OUT}/844x390-page-P${String(n).padStart(2, '0')}.png` });
        }
      }
      const r = Object.values(rels).map((x) => JSON.stringify(x));
      ok(`${v.name}/${mode} 지도 위치·크기 P04=P06=P08`, new Set(r).size === 1, r.join(' '));
    }

    if (v.name === 'portrait') {
      await setMode(page, 'scroll');
      for (const n of [2, 3, 11]) {
        await page.evaluate((n) => document.querySelector('#scene' + (n - 1)).scrollIntoView(), n);
        const el = await page.$(`#scene${n - 1} .illustration`);
        await el.screenshot({ path: `${OUT}/390-P${String(n).padStart(2, '0')}.png` });
      }
    }
    // 5·7·9쪽 도해 실측(스크롤 모드): 표시 폭, 배율, 한 화면 안에 도해 전체가 들어오는지, 9쪽 두 그림 같은 크기
    await setMode(page, 'scroll');
    for (const n of LEGENDS) {
      await page.evaluate((n) => { document.querySelector('#scene' + (n - 1) + ' .card-art').scrollIntoView(); scrollBy(0, -document.querySelector('.nar-bar').getBoundingClientRect().height - 4); }, n);
      await page.waitForTimeout(80);
      const d = await page.evaluate((n) => {
        const ims = [...document.querySelectorAll('#scene' + (n - 1) + ' .card-art img')];
        const bar = document.querySelector('.nar-bar').getBoundingClientRect().height;
        return ims.map((i) => { const r = i.getBoundingClientRect(); return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), nat: i.naturalWidth, fits: r.height <= innerHeight - bar + 0.5 }; });
      }, n);
      const tag = `${v.name} P${String(n).padStart(2, '0')}`;
      results.push(`INFO ${tag} 도해 표시 ${d.map((x) => `${x.w}×${x.h}px(원본 ${x.nat}px, 배율 ${(x.w / x.nat).toFixed(2)})`).join(' + ')}`);
      ok(`${tag} 도해 전체가 한 화면 높이 안`, d.every((x) => x.fits));
      if (n === 9) ok(`${tag} 평소·감기 그림 같은 크기`, d.length === 2 && d[0].w === d[1].w && d[0].h === d[1].h && d[0].nat === d[1].nat);
      await page.screenshot({ path: `${OUT}/${v.width}x${v.height}-P${String(n).padStart(2, '0')}.png` });
      if (v.name === 'portrait') {
        const el = await page.$(`#scene${n - 1} figure`);
        await el.screenshot({ path: `${OUT}/390-P${String(n).padStart(2, '0')}-card.png` });
      }
    }
    // 페이지 모드 스와이프(왼쪽으로 밀면 다음 쪽)
    await setMode(page, 'page'); await goPage(page, 3);
    await page.evaluate(() => {
      const t = document.querySelector('main');
      const mk = (x) => new Touch({ identifier: 1, target: t, clientX: x, clientY: 300 });
      t.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(300)], changedTouches: [mk(300)], bubbles: true }));
      t.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(150)], bubbles: true }));
    });
    const after = await page.evaluate(() => document.querySelector('.nar-count').textContent);
    ok(`${v.name} 스와이프 4→5쪽`, after.startsWith('5 /'), after);

    // 이미지 디코딩·4:3·중복
    const imgs = await page.evaluate(async () => Promise.all([...document.querySelectorAll('main img')].map(async (im) => {
      im.loading = 'eager'; try { await im.decode(); } catch (e) { return { err: String(e) }; }
      return { w: im.naturalWidth, h: im.naturalHeight, src: im.src };
    })));
    const hashes = imgs.map((i) => i.src ? crypto.createHash('sha256').update(i.src).digest('hex') : 'x');
    ok(`${v.name} 이미지 디코딩 ${imgs.length}개`, imgs.every((i) => !i.err && i.w > 0));
    ok(`${v.name} 이미지 4:3`, imgs.every((i) => Math.abs(i.w * 3 - i.h * 4) <= 4));
    ok(`${v.name} 이미지 중복 없음`, new Set(hashes).size === hashes.length);
    ok(`${v.name} 이미지 13장(9쪽 비교 2장)`, imgs.length === 13, String(imgs.length));
    const alts = await page.$$eval('main img', (a) => a.map((i) => i.getAttribute('alt') || ''));
    ok(`${v.name} alt 13/13`, alts.every((t) => t.trim().length >= 5));
    // 화면에 표시된 그림 비율 4:3
    const shown = await page.$$eval('main img', (a) => a.map((i) => { const r = i.getBoundingClientRect(); return r.width ? Math.abs(r.width * 3 - r.height * 4) : 0; }));
    ok(`${v.name} 표시 비율 4:3`, shown.every((d) => d <= 4));
    // 내부 링크
    const links = await page.$$eval('a[href]', (a) => [...new Set(a.map((x) => x.href))]);
    for (const u of links.filter((x) => x.startsWith('http://127.0.0.1'))) {
      const st = await page.evaluate(async (u) => (await fetch(u.split('#')[0])).status, u);
      ok(`${v.name} 내부 링크 ${u.replace(/^http:\/\/127\.0\.0\.1:\d+/, '')}`, st === 200, String(st));
      if (u.includes('#')) ok(`${v.name} 앵커 ${u.split('#')[1]}`, await page.evaluate((id) => !!document.getElementById(id), u.split('#')[1]));
    }
    await ctx.close();
  }
  for (const n of [...MAPS, ...LEGENDS]) ok(`P${String(n).padStart(2, '0')} 화면·모드별 같은 정보`, texts[n].size === 1, [...texts[n]].join(' | '));

  // 인쇄
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  const pr = await page.evaluate(() => [...document.querySelectorAll('.imagine-map, .card-legend')].map((e) => e.getBoundingClientRect().height > 0));
  ok('인쇄 지도·범례 6곳 표시', pr.length === 6 && pr.every(Boolean));
  const pdf = await page.pdf({ path: `${OUT}/print.pdf`, format: 'A4', landscape: true, printBackground: true });
  ok('인쇄 PDF 생성', pdf.length > 0, `${pdf.length}B`);
  await browser.close();
  ok('JS 오류 없음', errors.length === 0, errors.join(' / '));
  fs.writeFileSync(`${OUT}/results.txt`, results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => !r.startsWith('INFO')).length - fail}/${results.filter((r) => !r.startsWith('INFO')).length} 통과`);
  process.exit(fail ? 1 : 0);
})();

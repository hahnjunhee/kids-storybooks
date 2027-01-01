// 팟캐스트 탐색·재생·뒤로가기 브라우저 시험(Playwright Chromium). run-tests.sh로 실행한다.
// 공개 회차 수는 계속 늘어나므로 기대값은 episodes.json에서 계산한다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/kids-storybooks';
const HOME = BASE + '/index.html';
const ONLY = process.argv[2];
const json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const MYTH = json('classical-mythology/episodes.json'), WORLD = json('world-folktales/episodes.json'), STAR = json('starlight-stories/episodes.json'), KR = json('korean-folktales/episodes.json'), SCI = json('curious-explorer/episodes.json');
const mythKey = e => e.id.match(/\d+/g).map(Number);
const QUEUE = {
  myth: [...MYTH].sort((a, b) => mythKey(a)[0] - mythKey(b)[0] || mythKey(a)[1] - mythKey(b)[1]),
  world: [...WORLD.filter(e => !e.series || e.series === 'folktales-1'), ...WORLD.filter(e => e.series === 'folktales-2')],
  starlight: [...STAR.filter(e => !e.series || e.series === 'starlight'), ...STAR.filter(e => e.series === 'starlight-2')],
};
const VER = Object.fromEntries([...MYTH, ...WORLD, ...STAR, ...KR, ...SCI].filter(e => e.v).map(e => ['gk-ver-' + e.id, String(e.v)]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let fails = 0, passes = 0, browser;
function ok(name, cond, detail) { cond ? passes++ : fails++; if (!cond || process.env.VERBOSE) console.log((cond ? '  ok   ' : '  FAIL ') + name + (detail === undefined ? '' : ' — ' + JSON.stringify(cond && detail && detail.want !== undefined ? detail.got : detail))); }
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

/* seed: localStorage 초기값. 회차 버전 키는 늘 함께 넣어 진도가 초기화되지 않게 한다 */
async function open(hash, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', e => p.errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) p.errs.push(m.text()); });
  if (o.route) await o.route(p);
  await p.goto(BASE + '/tools/podcast-tests/blank.html');
  await p.evaluate(([l, s]) => { for (const k in l) localStorage[k] = l[k]; for (const k in s) sessionStorage[k] = s[k]; }, [{ ...VER, ...o.seed }, o.session || {}]);
  await p.goto(HOME + hash);
  await ready(p);
  return p;
}
const ready = async p => { await p.waitForFunction(() => document.querySelectorAll('#homeBooks .book').length && GROUPS.every(g => g.status !== 'loading')); await sleep(150); };
/* 화면 상태 한 줄: 덮은 화면 / 탭 / 펼친 작품군 / 시즌 / 미니 */
const st = p => p.evaluate(() => {
  const vis = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
  const over = vis('#epBack') ? 'detail' : vis('#gkPlayerScript') ? 'script' : vis('#gkPlayerMain') ? 'player' : '-';
  const g = document.querySelector('[data-group][aria-expanded=true]'), c = document.querySelector('.chip[aria-pressed=true]');
  const t = document.querySelector('nav.bottom [aria-current]').dataset.tab;
  return [over, t, t === 'pod' && g ? g.dataset.group : '-', t === 'pod' && c ? 'S' + c.dataset.season : '-', document.querySelector('#gkMini').hidden ? '-' : 'mini'].join(' ');
});
const snd = p => p.evaluate(() => { const a = document.querySelector('#gkAu'); return { id: a.dataset.id || null, paused: a.paused, t: a.currentTime, rate: a.playbackRate, src: a.getAttribute('src') }; });
const playing = p => p.waitForFunction(() => { const a = document.querySelector('#gkAu'); return !a.paused && a.readyState >= 3 && a.currentTime > 0; });
const play = async (p, id) => { await p.click(`[data-row="${id}"] [data-ep-play]`); await playing(p); };
const toEnd = async p => { const id = (await snd(p)).id; await p.evaluate(() => { const a = document.querySelector('#gkAu'); a.currentTime = a.duration - 0.4; }); await p.waitForFunction(x => { const a = document.querySelector('#gkAu'); return a.ended || a.dataset.id !== x; }, id, { timeout: 8000 }); await sleep(400); };
const back = async p => { await p.evaluate(() => history.back()); await sleep(250); };
const text = (p, s) => p.evaluate(x => { const e = document.querySelector(x); return e && e.getClientRects().length ? e.textContent : null; }, s);
const rows = p => p.$$eval('#seriesList [data-row]', l => l.map(e => e.dataset.row));
const ls = (p, k) => p.evaluate(x => localStorage.getItem(x), k);
const done = ids => Object.fromEntries(ids.map(i => ['gk-done-' + i, '1']));
const ids = l => l.map(e => e.id);

const T = {
  async 'M01 작품군과 시즌'() {
    const p = await open('#podcast');
    eq('작품군 5개', await p.$$eval('[data-group]', l => l.map(x => x.dataset.group)), ['myth', 'world', 'korean', 'starlight', 'science']);
    eq('처음엔 모두 접힘', await st(p), '- pod - - -');
    eq('공개 회차가 모두 한 번씩 연결', await p.evaluate(() => allEps().length), MYTH.length + WORLD.length + STAR.length + KR.length + SCI.length);
    for (const k in QUEUE) eq(k + ' 큐 순서', await p.evaluate(x => GRP[x].eps.map(e => e.id), k), ids(QUEUE[k]));
    await p.click('[data-group=myth]');
    eq('신화는 한 시즌만', await rows(p), ids(QUEUE.myth.filter(e => mythKey(e)[0] === 1)));
    eq('시즌 칩 수', await p.$$eval('.chip', l => l.length), new Set(QUEUE.myth.map(e => mythKey(e)[0])).size);
    await p.click('[data-group=korean]');
    eq('단일 시즌은 칩 없음', await p.$$eval('.chip', l => l.length), 0);
    ok('단일 시즌 표기', /^1화 · /.test(await text(p, '.ep small')));
    eq('콘솔 오류', p.errs, []); return p;
  },
  async 'M01 잘못된 행·부분 오류'() {
    const row = (id, num, x = {}) => ({ id, num, title: id, desc: '', emoji: '🎧', dur: 600, audio: 'world-folktales/audio/a.opus', script: 'world-folktales/scripts/a.md', ...x });
    let star = 0;
    const p = await open('#podcast', { route: async p => {
      await p.route('**/world-folktales/episodes.json', r => r.fulfill({ json: [row('wf-catching-fire', '1화'), row('wf-new', '2화'), row('wf-nine-sticks', '3화', { series: 'folktales-1' }), row('wf-typo', '4화', { series: 'folktale-2' }), row('wf-b', '17화', { series: 'folktales-2' }), row('wf-a', '16화', { series: 'folktales-2' }), row('wf-a', '18화', { series: 'folktales-2' }), row('wf-c', '17화', { series: 'folktales-2' }), row('wf-proto', '19화', { series: 'constructor' })] }));
      await p.route('**/classical-mythology/episodes.json', r => r.fulfill({ json: ['s10e1', 's2e10', 's2e2', 'sXe1'].map(i => row(i, '', { audio: 'classical-mythology/audio/a.opus', script: 'classical-mythology/scripts/a.md' })) }));
      await p.route('**/starlight-stories/episodes.json', r => star++ ? r.continue() : r.fulfill({ status: 500 }));
    } });
    eq('시리즈 미표기·오타·중복 제외, 숫자 정렬', await p.evaluate(() => [GRP.world.eps.map(e => e.id), GRP.world.bad, GRP.myth.eps.map(e => e.id)]), [['wf-catching-fire', 'wf-nine-sticks', 'wf-a', 'wf-b'], 5, ['s2e2', 's2e10', 's10e1']]);
    eq('자리를 모르는 행이 있으면 작품군 전체를 불확실로', await p.evaluate(() => [GRP.world.unsure, GRP.myth.unsure]), [true, true]);
    ok('일부 누락 표시', /일부를 불러오지 못했어요/.test(await text(p, '[data-group=world] small')));
    eq('다시 불러오기는 해당 작품군만', await p.$$eval('#seriesList .retry', l => l.map(x => x.dataset.retry)), ['myth', 'world', 'starlight']);
    await p.click('.retry[data-retry=starlight]'); await ready(p);
    eq('다시 불러오기', await p.evaluate(() => GRP.starlight.eps.length), STAR.length);
    return p;
  },
  async 'M01 빠진 회차의 자리'() {
    const row = (id, x = {}) => ({ ...MYTH.find(e => e.id === id), v: undefined, ...x }), bad = id => row(id, { dur: 0 });
    for (const [name, list, want] of [
      ['순서가 섞인 중간 누락', [row('s1e3'), bad('s1e2'), row('s1e1'), row('s1e4')], [['s1e1', true], ['s1e3', false], ['s1e4', false]]],
      ['첫 행 누락', [bad('s1e1'), row('s1e2'), row('s1e3')], [['s1e2', false], ['s1e3', false]]],
      ['중복 행은 구멍이 아님', [row('s1e1'), row('s1e2'), row('s1e2'), row('s1e3')], [['s1e1', false], ['s1e2', false], ['s1e3', false]]],
      ['고친 행이 따로 있음', [row('s1e1'), bad('s1e2'), row('s1e2')], [['s1e1', false], ['s1e2', false]]],
      ['모두 잘못됨', [bad('s1e1'), bad('s1e2')], 'error'],
    ]) {
      let n = 0;
      const p = await open('#myth', { route: p => p.route('**/classical-mythology/episodes.json', r => n++ ? r.continue() : r.fulfill({ json: list })) });
      eq(name, await p.evaluate(() => GRP.myth.status === 'error' ? 'error' : GRP.myth.eps.map(e => [e.id, e.gap])), want);
      if (name.startsWith('순서')) {
        await play(p, 's1e1'); await toEnd(p); eq('누락 앞에서 멈춤', [(await snd(p)).id, (await snd(p)).paused], ['s1e1', true]); ok('멈춘 이유', /확인하지 못해/.test(await text(p, '#gkToast')));
        await p.click('#gkOpen'); await p.click('#gkNext'); await sleep(200); eq('직접 다음도 같은 안내', [(await snd(p)).id, /확인하지 못했어요/.test(await text(p, '#gkToast'))], ['s1e1', true]); await p.click('#gkClose'); await sleep(250);
        await p.evaluate(() => { const b = document.querySelector('.retry'); b.click(); document.querySelector('.retry').click(); }); await ready(p); eq('연달아 다시 불러와도 한 번만', await p.evaluate(() => [GRP.myth.eps.length, P.byId.get('s1e1').gap]), [MYTH.length, false]);
      }
      await p.context().close();
    }
  },
  async 'M01 등록 규칙과 늦은 응답'() {
    const like = (l, x) => ({ ...l[0], v: undefined, series: undefined, ...x });
    const p = await open('#podcast', { seed: { 'ksb-ui-group': 'mythx' }, route: async p => {
      await p.route('**/classical-mythology/episodes.json', r => r.fulfill({ json: [...MYTH, like(MYTH, { id: 's7e1' })] }));
      await p.route('**/world-folktales/episodes.json', r => r.fulfill({ json: [...WORLD, like(WORLD, { id: 'wf-x3', num: '21화', series: 'folktales-3' })] }));
      await p.route('**/starlight-stories/episodes.json', r => r.fulfill({ json: [...STAR, like(STAR, { id: 'st-x3', num: '19화', series: 'starlight-3' }), like(STAR, { id: 'st-new-one', num: '20화' })] }));
    } });
    eq('신화 새 시즌은 자동 등록', await p.evaluate(() => [P.byId.get('s7e1').season, GRP.myth.bad]), [7, 0]);
    eq('등록 안 된 시즌·시리즈 미표기 신규는 제외', await p.evaluate(() => [GRP.world.bad, GRP.starlight.bad, ['wf-x3', 'st-x3', 'st-new-one'].filter(i => P.byId.has(i))]), [1, 2, []]);
    eq('명시한 시즌 1', await p.evaluate(e => ingest(GRP.world, [e]).out.map(x => x.season), { ...WORLD[0], id: 'wf-explicit', series: 'folktales-1' }), [1]);
    await p.click('#navHome'); await p.click('#navPod'); await sleep(200); eq('손상된 작품군 값은 지우고 접힘', [await st(p), await ls(p, 'ksb-ui-group')], ['- pod - - -', null]);
    await p.evaluate(async list => { // 먼저 보낸 요청이 나중에 도착
      const f = window.fetch, go = []; window.fetch = () => new Promise(r => go.push(d => r(new Response(JSON.stringify(d))))); const a = loadGroup(GRP.korean), b = loadGroup(GRP.korean); go[1](list); await b; go[0](list.slice(0, 1)); await a; window.fetch = f;
    }, KR); eq('늦은 이전 응답은 버림', await p.evaluate(() => GRP.korean.eps.length), KR.length);
    return p;
  },
  async 'M05 늦은 닫기·닫는 중 조작'() {
    const p = await open('#myth'); await play(p, 's1e1'); await p.click('#gkOpen'); await sleep(150);
    eq('닫는 중에는 다른 조작을 받지 않음', await p.evaluate(() => { const t = au.currentTime; document.querySelector('#gkClose').click(); document.querySelector('#gkRe').click(); document.querySelector('#gkRate').click(); document.querySelector('#gkMore').click(); document.querySelector('#gkNext').click(); document.querySelector('#gkF').click(); return [au.currentTime >= t && au.currentTime < t + 5 && PL.ep.id === 's1e1', document.querySelectorAll('dialog[open]').length, !!PL.undo]; }), [true, 0, false]);
    await sleep(300); eq('닫힘', await st(p), '- pod myth S1 mini');
    await p.click('#gkOpen'); await sleep(150); const n = await p.evaluate(() => { window.__back = history.back.bind(history); window.__n = 0; history.back = () => { window.__n++; }; return history.length; });
    await p.click('#gkClose'); await p.click('#gkClose'); await sleep(1400); eq('이동이 늦으면 화면만 닫고 다시 되돌리지 않음', [await st(p), await p.evaluate(() => [window.__n, history.length])], ['- pod myth S1 mini', [1, n]]);
    await p.evaluate(() => window.__back()); await sleep(300); eq('늦게 이동해도 한 단계', [await st(p), await p.evaluate(() => location.hash)], ['- pod myth S1 mini', '#myth']);
    eq('콘솔 오류', p.errs, []); return p;
  },
  async 'M02 시즌 선택과 기억'() {
    const p = await open('#myth');
    eq('첫 시즌', await st(p), '- pod myth S1 -');
    const n = await p.evaluate(() => history.length);
    await p.click('[data-season="4"]');
    eq('시즌4', [await st(p), await rows(p)], ['- pod myth S4 -', ids(QUEUE.myth.filter(e => mythKey(e)[0] === 4))]);
    eq('시즌은 방문 기록을 늘리지 않음', await p.evaluate(() => history.length), n);
    eq('직접 고른 시즌 저장', await ls(p, 'ksb-ui-season:myth'), 'S4');
    eq('기존 열림 값 호환', await p.evaluate(() => JSON.parse(sessionStorage['library-v32']).open), ['myth']);
    await p.reload(); await ready(p); eq('새로고침 복원', await st(p), '- pod myth S4 -');
    await p.goto(HOME); await ready(p); await p.goto(HOME + '#myth'); await ready(p); eq('다시 들어와도 기억', await st(p), '- pod myth S4 -');
    await p.evaluate(() => { location.hash = '#folktales'; }); await sleep(300);
    eq('#folktales는 세계 시즌1', await st(p), '- pod world S1 -');
    await p.click('[data-season="2"]'); await p.reload(); await ready(p); eq('새로고침은 마지막 선택', await st(p), '- pod world S2 -');
    await p.evaluate(() => { location.hash = '#myth'; }); await sleep(200); await p.evaluate(() => { location.hash = '#podcast'; }); await sleep(300); eq('#podcast는 접힘', await st(p), '- pod - - -');
    return p;
  },
  async 'M02 옛 열림 값 이관'() {
    for (const [o, sid, want, sea] of [[['folktales-1', 'folktales-2'], null, '- pod world S2 -', { world: 'S2' }], [['starlight-2', 'myth'], 'st-orion', '- pod starlight S2 mini', { starlight: 'S2', myth: null }], [[], null, '- pod - - -', {}]]) {
      const p = await open('', { session: { 'library-v32': JSON.stringify({ tab: 'pod', open: o }), ...(sid ? { 'ksb-session': JSON.stringify({ id: sid }) } : {}) } });
      await p.click('#navPod'); await sleep(200);
      eq('이관 ' + o, await st(p), want);
      for (const k in sea) eq('시즌 키 ' + k, await ls(p, 'ksb-ui-season:' + k), sea[k]);
      eq('완료 표식', await ls(p, 'ksb-ui-migrated'), '1'); await p.context().close();
    }
    const A = { 'library-v32': '{"tab":"pod","open":[]}', 'ksb-session': '{"id":"s1e1"}' };
    let q = await open('', { session: A }); await q.click('#navPod'); await sleep(200); eq('옛 빈 배열은 접힘 유지', [await st(q), await ls(q, 'ksb-ui-group')], ['- pod - - mini', 'closed']); await q.context().close();
    q = await open(''); eq('옛 값이 없으면 이관 안 함', await ls(q, 'ksb-ui-migrated'), null);
    await q.reload(); await ready(q); eq('새 화면의 값도 이관 안 함', [await ls(q, 'ksb-ui-migrated'), await ls(q, 'ksb-ui-group')], [null, null]); await q.context().close();
    for (const bad of ['{"open":"myth"}', '{"open":["nope"]}', '{{']) { q = await open('', { session: { 'library-v32': bad } }); eq('손상값 ' + bad, [await ls(q, 'ksb-ui-migrated'), q.errs], [null, []]); await q.context().close(); }
    q = await open('', { seed: { 'ksb-ui-group': 'korean' }, session: { 'library-v32': '{"open":["starlight-2"]}' } }); eq('새 키가 있으면 옛 값 안 읽음', [await ls(q, 'ksb-ui-group'), await ls(q, 'ksb-ui-season:starlight')], ['korean', null]); await q.context().close();
    q = await open('', { route: p => p.addInitScript(() => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.__fail !== false && /^ksb-ui-season/.test(k)) throw new Error('quota'); return f.call(this, k, v); }; }), session: { 'library-v32': '{"open":["starlight-2"]}' } });
    eq('저장 실패면 완료로 적지 않음', [await ls(q, 'ksb-ui-migrated'), await ls(q, 'ksb-ui-group')], [null, null]); await q.context().close();
    const p = await open('', { seed: { 'ksb-ui-group': 'closed' }, session: { 'library-v32': '{"open":["myth"]}' } });
    await p.click('#navPod'); await sleep(200); eq('직접 접은 값이 우선', await st(p), '- pod - - -'); return p;
  },
  async 'M03 이어듣기 후보'() {
    const m = QUEUE.myth, all = ids(m), S = (n, i) => m.filter(e => mythKey(e)[0] === n)[i];
    const cand = p => p.evaluate(() => { const c = candidate(); return c && [c.kind, c.ep && c.ep.id]; });
    const cases = [
      ['이력 없음', {}, null],
      ['마지막 회차 부분청취', { 'ksb-last-ep': 's2e1', 'gk-pos-s2e1': '300', 'gk-pos-s1e3': '50' }, ['part', 's2e1']],
      ['완청 뒤 다음 미청취(시즌 경계)', { 'ksb-last-ep': S(1, 4).id, ...done(ids(m.slice(0, 5))) }, ['next', S(2, 0).id]],
      ['뒤가 모두 완청이면 앞쪽', { 'ksb-last-ep': all.at(-1), ...done(all.filter(i => i !== 's1e2')) }, ['next', 's1e2']],
      ['전편 완청', { 'ksb-last-ep': all.at(-1), ...done(all) }, ['all', all[0]]],
      ['완청 회차 재청취', { 'ksb-last-ep': 's1e2', 'gk-pos-s1e2': '100', ...done(all) }, ['part', 's1e2']],
      ['마지막 기록 없음: 표시 순서 첫 작품군', { 'gk-pos-kf-none': '5', 'gk-pos-wf-the-drum': '60', 'gk-pos-s3e2': '60' }, ['part', 's3e2']],
      ['새 버전으로 진도가 지워짐', { 'ksb-last-ep': 's1e2', 'gk-pos-s1e2': '60', 'gk-done-s1e2': '1', 'gk-ver-s1e2': '0', 'gk-pos-s1e3': '60' }, ['unknown', null]],
      ['새 버전 기록은 다른 작품군으로 옮기지 않음', { 'ksb-last-ep': 's1e1', 'gk-pos-s1e1': '60', 'gk-ver-s1e1': '0', ['gk-pos-' + KR[0].id]: '60' }, ['unknown', null]],
      ['듣지 않은 마지막 회차는 기준이 아님', { 'ksb-last-ep': 's1e1', ['gk-pos-' + KR[0].id]: '60' }, ['part', KR[0].id]],
      ['듣지 않은 마지막 회차뿐이면 숨김', { 'ksb-last-ep': 's1e1', 'gk-pos-s1e1': '0' }, null],
      ['두 작품군 부분청취: 마지막 회차 쪽', { 'ksb-last-ep': KR[0].id, ['gk-pos-' + KR[0].id]: '60', 'gk-pos-s1e1': '60' }, ['part', KR[0].id]],
      ['없는 회차', { 'ksb-last-ep': 's99e1' }, ['unknown', null]],
    ];
    for (const [name, seed, want] of cases) {
      const p = await open('', { seed }); const got = await cand(p); eq(name, got && [got[0], got[1] || null], want);
      const home = await p.evaluate(() => { const b = document.querySelector('#contListen [data-cont]'); return b && b.dataset.cont; });
      await p.click('#navPod'); await sleep(150);
      eq(name + ' 홈=팟캐스트', await p.evaluate(() => { const b = document.querySelector('[data-fk=top-open]'); return b && b.dataset.cont; }), home); await p.context().close();
    }
    const p = await open('#myth', { seed: { 'ksb-last-ep': 's2e1', 'gk-pos-s2e1': '300', 'gk-pos-s1e3': '50', 'gk-pos-s4e2': '90' } });
    eq('이어듣기 시즌으로 열림', await st(p), '- pod myth S2 -');
    eq('상단 카드와 같으면 배너 생략', await text(p, '[data-fk=ban-open]'), null);
    ok('다른 시즌 안내는 큐 순서 첫 회차', /S1 · 3화/.test(await text(p, '.else')));
    await p.click('.else'); await sleep(200);
    eq('안내는 시즌만 옮김', [await st(p), (await snd(p)).src, await ls(p, 'ksb-ui-season:myth')], ['- pod myth S1 -', null, null]);
    ok('시즌 배너', /이어듣기 · 시즌 1/.test(await text(p, '[data-fk=ban-open]')));
    eq('상단 카드와 같은 안내 생략', await text(p, '.else') === null || !/S2 · 1화/.test(await text(p, '.else')), true);
    await play(p, 's1e1'); await p.click('#gkMiniX'); await sleep(200);
    eq('미니 ✕ 뒤 세션 없음', await p.evaluate(() => [!!active(), sessionStorage.getItem('ksb-session')]), [false, null]);
    await p.context().close();
    const z = await open('#myth', { seed: { 'ksb-last-ep': 's1e1', 'gk-pos-s1e1': '60', 'gk-ver-s1e1': '0' } }); eq('새 버전 표식', await ls(z, 'ksb-last-stale'), 's1e1');
    await play(z, 's1e1'); eq('다시 들으면 표식을 지움', await ls(z, 'ksb-last-stale'), null); await z.context().close();
    const q = await open('', { seed: { 'ksb-last-ep': 's1e2', 'gk-pos-s1e2': '60', ['gk-pos-' + KR[0].id]: '60' }, route: p => p.route('**/classical-mythology/episodes.json', r => r.fulfill({ status: 500 })) });
    eq('목록 오류면 미확인', (await cand(q)).slice(0, 1), ['unknown']); ok('홈에서 다시 불러오기', await q.$('#contListen [data-retry=myth]')); return q;
  },
  async 'M04 소개는 재생에 영향 없음'() {
    const p = await open('#myth'); await play(p, 's1e1');
    eq('▶는 미니 재생', await st(p), '- pod myth S1 mini');
    eq('재생 중 표시', await p.getAttribute('[data-row=s1e1] [data-ep-play]', 'aria-label').then(s => s.slice(0, 4)), '일시정지');
    const a = await snd(p), meta = await p.evaluate(() => navigator.mediaSession.metadata.title);
    await p.click('[data-row=s1e3] .ep-open'); await sleep(300);
    eq('소개 열림', await st(p), 'detail pod myth S1 -');
    const b = await snd(p);
    eq('재생 그대로', [b.id, b.src, b.paused, await ls(p, 'ksb-last-ep'), await p.evaluate(() => navigator.mediaSession.metadata.title)], [a.id, a.src, false, 's1e1', meta]);
    await toEnd(p);
    eq('자동 다음 뒤에도 소개 유지', [(await snd(p)).id, await st(p), await text(p, '#epGo')], ['s1e2', 'detail pod myth S1 -', '듣기']);
    await toEnd(p);
    eq('같은 회차가 되면 플레이어 열기', [(await snd(p)).id, await text(p, '#epGo')], ['s1e3', '플레이어 열기']);
    await p.click('#epGo'); await sleep(200); eq('전체 재생 화면', await st(p), 'player pod myth S1 -');
    await back(p); eq('Back 한 번에 목록', await st(p), '- pod myth S1 mini');
    await p.click('[data-row=s1e5] .ep-open'); await sleep(200); await p.click('#epGo'); await playing(p);
    eq('소개 ▶', [await st(p), (await snd(p)).id], ['player pod myth S1 -', 's1e5']);
    ok('이전 회차 위치 저장', await ls(p, 'gk-pos-s1e3') !== null);
    await back(p); eq('소개 ▶ 뒤 Back', await st(p), '- pod myth S1 mini');
    await p.click('[data-row=s1e5] [data-ep-play]'); await sleep(200); eq('⏸', (await snd(p)).paused, true);
    eq('콘솔 오류', p.errs, []); return p;
  },
  async 'M04 시즌 경계 연속재생'() {
    for (const [k, hash] of [['myth', '#myth'], ['world', '#folktales'], ['starlight', '#podcast']]) {
      const q = QUEUE[k], p = await open(hash); if (k === 'starlight') await p.click('[data-group=starlight]');
      const i = await p.evaluate(x => inSeason(GRP[x], 1).length, k);
      await play(p, q[i - 1].id); await toEnd(p); await playing(p);
      eq(k + ' 다음 시즌으로', (await snd(p)).id, q[i].id);
      ok(k + ' 보던 시즌은 그대로', / S1 /.test(await st(p)));
      await p.evaluate(x => selectEp(P.byId.get(x), true, true), q.at(-1).id); await playing(p); await toEnd(p);
      eq(k + ' 작품군 마지막에서 정지', [(await snd(p)).id, (await snd(p)).paused], [q.at(-1).id, true]);
      ok(k + ' 큐 끝 안내', /마지막 회차가 끝났어요/.test(await text(p, '#gkToast')));
      await p.context().close();
    }
    const p = await open('#myth', { seed: { 'ksb-cont': 'one' } }); await play(p, 's1e1'); await toEnd(p);
    eq('한 편만', [(await snd(p)).id, (await snd(p)).paused], ['s1e1', true]); return p;
  },
  async 'M04 처음부터·되돌리기'() {
    const p = await open('#myth', { seed: { 'gk-pos-s1e2': '200', ...done(['s1e2']) } }); await play(p, 's1e2');
    await p.click('#gkOpen'); await p.click('#gkTmBtn'); await sleep(200);
    ok('저장 위치부터', (await snd(p)).t >= 200);
    await p.click('#gkRe'); await sleep(500); let s = await snd(p);
    ok('0초부터 재생', s.t < 3 && !s.paused, s);
    eq('기록·타이머 유지', [await ls(p, 'gk-done-s1e2'), await p.evaluate(() => __ksbTimer.active)], ['1', true]);
    const box = await (await p.$('#gkToast button')).boundingBox(); ok('되돌리기 44px', box.height >= 44 && box.width >= 44, box);
    await p.click('#gkToast button'); await sleep(300); s = await snd(p); ok('되돌림', s.t >= 200 && !s.paused, s);
    await p.click('#gkPP'); await sleep(200); await p.click('#gkRe'); await sleep(300); ok('일시정지에서도 재생', !(await snd(p)).paused);
    await p.click('#gkToast button'); await sleep(300); s = await snd(p); ok('일시정지 상태로 되돌림', s.t >= 200 && s.paused, s);
    await p.focus('#gkRe'); await p.keyboard.press('Enter'); await sleep(150); eq('되돌리기가 초점을 뺏지 않음', await p.evaluate(() => document.activeElement.id), 'gkRe');
    await p.keyboard.press('Tab'); eq('Tab 한 번에 되돌리기', await p.evaluate(() => document.activeElement.textContent), '되돌리기'); await p.keyboard.press('Enter'); await sleep(200); eq('실행 뒤 초점', await p.evaluate(() => document.activeElement.id), 'gkRe');
    await p.click('#gkRe'); await sleep(200); await p.click('#gkF'); await sleep(200); eq('이동하면 되돌리기 사라짐', await p.$$eval('#gkToast button', l => l.length), 0);
    await p.click('#gkRe'); await sleep(5400); eq('5초 뒤 사라짐', await p.$$eval('#gkToast button', l => l.length), 0);
    return p;
  },
  async 'M04 음원 오류와 재시도'() {
    let bad = true;
    const p = await open('#myth', { seed: { 'gk-pos-s1e1': '120' }, route: p => p.route('**/audio/s1e1.opus*', r => bad ? r.abort() : r.continue()) });
    await p.click('[data-row=s1e1] [data-ep-play]'); await sleep(600);
    ok('오류 표시', /불러오지 못했어요/.test(await text(p, '[data-row=s1e1] .st')));
    await p.click('#gkOpen'); bad = false; await p.click('#gkRe'); await playing(p); ok('처음부터 재시도는 0초', (await snd(p)).t < 5);
    return p;
  },
  async 'M05 뒤로가기 순서'() {
    const p = await open(''); const steps = [];
    await p.click('#navPod'); steps.push(await st(p));
    await p.click('[data-group=myth]'); await p.click('[data-season="2"]'); steps.push(await st(p));
    await play(p, 's2e1'); await p.click('#gkOpen'); steps.push(await st(p)); await p.click('#gkScrBtn'); await sleep(200); steps.push(await st(p));
    eq('앞으로', steps, ['- pod - - -', '- pod myth S2 -', 'player pod myth S2 -', 'script pod myth S2 -']);
    const b = []; for (let i = 0; i < 4; i++) { await back(p); b.push(await st(p)); }
    eq('뒤로', b, ['player pod myth S2 -', '- pod myth S2 mini', '- pod - - mini', '- home - - mini']);
    eq('재생 유지', (await snd(p)).paused, false);
    for (let i = 0; i < 3; i++) { await p.evaluate(() => history.forward()); await sleep(250); }
    eq('앞으로 가면 지금 재생', [await st(p), (await snd(p)).id], ['player pod myth S2 -', 's2e1']);
    await p.evaluate(() => { history.back(); }); await p.evaluate(() => { history.back(); }); await sleep(500); eq('연타', await st(p), '- pod - - mini');
    await p.click('[data-group=myth]'); await sleep(150);
    const n = await p.evaluate(() => history.length);
    for (let i = 0; i < 10; i++) { await p.click('#gkOpen'); await sleep(60); await p.click('#gkScrBtn'); await sleep(60); await p.click('#gkScrX'); await sleep(120); await p.click('#gkClose'); await sleep(120); }
    ok('열고 닫기 10번 뒤 기록 누적 없음', await p.evaluate(() => history.length) <= n + 2);
    await back(p); eq('그 뒤 Back 한 번', await st(p), '- pod - - mini');
    await p.click('#gkOpen'); await sleep(100); await p.evaluate(() => { document.querySelector('#gkClose').click(); document.querySelector('#gkClose').click(); }); await sleep(400);
    eq('닫기 연타는 한 번만', await st(p), '- pod - - mini');
    await p.click('#gkOpen'); await sleep(100); await p.evaluate(() => { document.querySelector('#gkClose').click(); }); await p.evaluate(() => history.back()); await sleep(400);
    eq('닫기 직후 Back은 각각 한 단계', await st(p), '- home - - mini');
    await p.click('#gkOpen'); await sleep(100); const len = await p.evaluate(() => { const s = { ...history.state, parentId: null }; history.replaceState(s, ''); cur = s; return history.length; });
    await p.click('#gkClose'); await sleep(300); eq('앞 칸을 확인할 수 없으면 화면만 닫음', [await st(p), await p.evaluate(() => [history.length, history.state.kind])], ['- home - - mini', [len, 'view']]);
    eq('콘솔 오류', p.errs, []); return p;
  },
  async 'M05 직접 링크·작품군 교체·이탈'() {
    const p = await open('#myth');
    await play(p, 's1e1'); await p.click('#gkOpen'); await back(p); eq('처음 화면 복원', await st(p), '- pod myth S1 mini');
    await p.click('[data-group=world]'); await sleep(100); await p.click('[data-group=world]'); await sleep(300);
    eq('바꾼 작품군을 접어도 사이트에 남음', [await st(p), p.url().startsWith(HOME)], ['- pod - - mini', true]);
    await p.click('#navPod'); eq('같은 탭은 그대로', await st(p), '- pod - - mini');
    await p.goBack(); await sleep(300); ok('다음 Back은 실제 이탈', /blank\.html/.test(p.url()), p.url());
    await p.goForward(); await ready(p); eq('돌아오면 멈춘 미니', [await st(p), (await snd(p)).paused], ['- pod - - mini', true]);
    await p.click('#gkOpen'); await p.click('#gkScrBtn'); await sleep(200); await p.reload(); await ready(p);
    eq('대본에서 새로고침', [await st(p), (await snd(p)).paused], ['- pod - - mini', true]);
    await back(p); eq('그 뒤 Back은 앞 칸(멈춘 재생 화면)', [await st(p), (await snd(p)).paused], ['player pod - - -', true]); await back(p); eq('한 번 더', await st(p), '- pod - - mini'); await p.evaluate(() => history.forward()); await sleep(250); ok('그 뒤 Forward에도 자동 재생 없음', (await snd(p)).paused);
    while ((await st(p)).split(' ')[0] !== '-') await back(p);
    await p.click('#gkMiniX'); eq('✕ 뒤 미디어 세션 정리', await p.evaluate(() => navigator.mediaSession.metadata), null); await p.reload(); await ready(p); eq('✕ 뒤에는 복원 안 함', await st(p), '- pod - - -');
    eq('콘솔 오류', p.errs, []); await p.context().close();
    const q = await open('#search'); await back(q); ok('#search 직접 진입 뒤 Back은 이탈', /blank\.html/.test(q.url()), q.url()); return q;
  },
  async 'M05 검색·홈 카드·작은 창'() {
    const p = await open('#search', { seed: { 'ksb-last-ep': 's1e1', 'gk-pos-s1e1': '100' } });
    await p.fill('#sq', '오르페우스'); await p.click('#sRes [data-ep]'); await sleep(200); eq('검색 소개', await st(p), 'detail find - - -');
    await p.click('#epGo'); await playing(p); await back(p);
    eq('검색어·결과 유지', [await st(p), await p.inputValue('#sq'), (await p.$$('#sRes [data-ep]')).length > 0], ['- find - - mini', '오르페우스', true]);
    await p.click('#gkMiniX'); await p.evaluate(() => { localStorage['ksb-last-ep'] = 's1e1'; }); await p.click('#navHome'); await sleep(200);
    await p.click('#contListen [data-cont]'); await playing(p); eq('홈 카드', [await st(p), (await snd(p)).id], ['player home - - -', 's1e1']);
    for (const [b, d] of [['#gkTmBtn', '#gkTm'], ['#gkRate', '#gkRt'], ['#gkMore', '#gkInfo']]) {
      if (b === '#gkTmBtn') await p.click(b);
      await p.click(b); eq(d + ' 열림', await p.$eval(d, e => e.open), true); await p.keyboard.press('Escape'); await sleep(100);
      eq(d + ' Esc는 창만 닫음', [await p.$eval(d, e => e.open), await st(p)], [false, 'player home - - -']);
    }
    await p.keyboard.press('Escape'); await sleep(250); eq('Esc', await st(p), '- home - - mini');
    eq('초점 복원', await p.evaluate(() => document.activeElement.dataset.fk), 'home-open');
    await p.click('#navPod'); await p.click('[data-season="2"]'); await p.click('#navFind'); await p.fill('#sq', '오르페우스'); await p.click('#sRes [data-ep]'); await sleep(200); await p.keyboard.press('Escape'); await sleep(250);
    eq('검색 결과로 초점 복원', await p.evaluate(() => !!document.activeElement.closest('#sRes')), true);
    return p;
  },
  async 'M07 타이머·속도'() {
    const p = await open('#myth'); await play(p, 's1e1'); await p.click('#gkOpen');
    await p.click('#gkTmBtn'); eq('첫 탭은 20분', await p.evaluate(() => Math.round(__ksbTimer.rem / 60000)), 20);
    for (const v of ['0', '181', '1.5', '']) { await p.click('#gkTmBtn'); await p.fill('#gkTmIn', v); await p.click('#gkTmSet'); eq('잘못된 값 ' + v, [await p.$eval('#gkTmErr', e => e.hidden), await p.evaluate(() => Math.round(__ksbTimer.rem / 60000))], [false, 20]); await p.keyboard.press('Escape'); }
    await p.click('#gkRate'); await p.click('[data-rate="1.5"]'); await sleep(200); eq('속도', [(await snd(p)).rate, await ls(p, 'ksb-rate'), await text(p, '#gkRateV')], [1.5, '1.5', '1.5x']);
    const r0 = await p.evaluate(() => remaining()); await sleep(2000); const d = r0 - await p.evaluate(() => remaining()); ok('배속과 무관한 실제 시간', d > 1700 && d < 2500, d);
    await p.click('#gkPP'); await sleep(200); const r1 = await p.evaluate(() => remaining()); await sleep(800); eq('일시정지 중엔 안 줄어듦', await p.evaluate(() => remaining()), r1); await p.click('#gkPP');
    await p.click('#gkTmBtn'); await p.click('#gkTmEnd'); eq('이번 화 끝', [await text(p, '#gkTmLbl'), JSON.parse(await ls(p, 'ksb-timer')).mode], ['이번 화 끝', 'end']);
    await p.click('#gkNext'); await playing(p); eq('회차를 바꾸면 새 회차로', [JSON.parse(await ls(p, 'ksb-timer')).ep, (await snd(p)).rate], ['s1e2', 1.5]);
    await p.click('#gkRe'); await sleep(200); eq('처음부터에도 유지', await text(p, '#gkTmLbl'), '이번 화 끝');
    await p.reload(); await ready(p); eq('새로고침 뒤 유지', [await p.evaluate(() => [__ksbTimer.mode, PL.rate]), (await snd(p)).rate], [['end', 1.5], 1.5]);
    await p.click('#gkMiniPP'); await playing(p); await toEnd(p); eq('이번 화 끝에서 정지', [(await snd(p)).id, (await snd(p)).paused, await ls(p, 'ksb-timer')], ['s1e2', true, null]); await p.context().close();
    const q = await open('#myth', { seed: { 'ksb-timer': '{"rem":1500,"expired":false,"ep":null}', 'ksb-rate': '9' } });
    eq('옛 타이머·잘못된 속도', await q.evaluate(() => [__ksbTimer.mode, PL.rate]), ['time', 1]);
    await play(q, 's1e1'); await sleep(2500); eq('만료', await q.evaluate(() => __ksbTimer.expired), true); await toEnd(q); eq('만료 뒤 회차 끝에서 정지', [(await snd(q)).id, (await snd(q)).paused], ['s1e1', true]);
    return q;
  },
  async 'M07 대본'() {
    const p = await open('#myth'); await play(p, 's1e1'); await p.click('#gkOpen'); await p.click('#gkScrBtn'); await p.waitForSelector('.say');
    const t = await text(p, '#gkScrTxt'); ok('TTS 표시 숨김', !/<(short |long )?pause>|<laugh>|<sigh>/.test(t));
    eq('모르는 표시는 보존', await p.evaluate(() => cueLine('가 <short pause> 나 <foo> 1 < 2 <laugh>')), '가 나 &lt;foo&gt; 1 &lt; 2 <span class="cue">(웃음)</span>');
    await p.evaluate(() => { document.querySelector('#gkScr').scrollTop = 500; }); await p.click('[data-pane=notes]'); await p.click('[data-pane=script]'); eq('탭별 스크롤', await p.$eval('#gkScr', e => e.scrollTop), 500);
    await p.click('#gkScrX'); await sleep(250); await p.click('#gkScrBtn'); await sleep(250); eq('다시 열어도 유지', await p.$eval('#gkScr', e => e.scrollTop), 500);
    await toEnd(p); await p.waitForFunction(() => PL.script.s1e2); await sleep(200);
    eq('자동 다음이면 새 대본 처음부터', [await text(p, '#gkScrT'), await p.$eval('#gkScr', e => e.scrollTop), (await text(p, '#gkScrTxt')) !== t], [MYTH.find(e => e.id === 's1e2').title, 0, true]);
    ok('다음 회차 안내', /S1 · 3화/.test(await text(p, '#gkAfter'))); return p;
  },
  async 'M07 여러 탭·스스로 재생 방지'() {
    const a = await open('#myth'); await play(a, 's1e1'); const b = await a.context().newPage(); await b.goto(HOME + '#myth'); await ready(b); await play(b, 's1e2'); await sleep(300);
    eq('나중 탭만 재생', [(await snd(a)).paused, (await snd(b)).paused], [true, false]);
    await b.click('#gkMiniPP'); await sleep(2700); await b.evaluate(() => document.querySelector('#gkAu').play().catch(() => {})); await sleep(200); eq('조작 없는 재생은 멈춤', (await snd(b)).paused, true); return a;
  },
  async 'M07 두 탭의 진도·타이머'() {
    const a = await open('#myth'), ctx = a.context(); await play(a, 's1e1'); await a.click('#gkOpen'); await a.click('#gkTmBtn'); await a.click('#gkClose'); await sleep(200);
    const b = await ctx.newPage(); await b.goto(HOME + '#myth'); await ready(b); await play(b, 's1e1'); await sleep(200);
    eq('새 탭이 남은 시간을 이어받음', await b.evaluate(() => Math.round(__ksbTimer.rem / 60000)), 20);
    await b.evaluate(() => { document.querySelector('#gkAu').currentTime = 300; }); await sleep(300); await b.click('#gkOpen'); await b.click('#gkTmBtn'); await b.click('#gkTmEnd'); await b.click('#gkPP'); await sleep(300);
    const want = [JSON.parse(await ls(b, 'ksb-timer')).mode, +await ls(b, 'gk-pos-s1e1') >= 300];
    const stale = async n => eq(n, [(JSON.parse(await ls(b, 'ksb-timer')) || {}).mode, +await ls(b, 'gk-pos-s1e1') >= 300], want);
    await a.evaluate(() => { leaving(); au.dispatchEvent(new Event('pause')); }); await stale('옛 탭을 떠나도 그대로');
    const c = await ctx.newPage(); await c.goto(HOME); await ready(c); await c.evaluate(() => leaving()); await stale('듣지 않는 새 탭도 그대로'); await c.close(); await a.close(); await stale('옛 탭을 닫아도 그대로');
    await b.reload(); await ready(b); eq('다시 열면 이번 화 끝 유지', await b.evaluate(() => [__ksbTimer.active, __ksbTimer.mode]), [true, 'end']);
    const d = await ctx.newPage(); await d.goto(HOME + '#myth'); await ready(d); await b.click('#gkOpen'); await b.click('#gkTmBtn'); await b.click('#gkTmOff'); await sleep(200); await d.evaluate(() => leaving()); eq('끈 타이머가 되살아나지 않음', await ls(b, 'ksb-timer'), null);
    await b.click('#gkTmBtn'); await b.click('#gkTmBtn'); await b.click('#gkTmEnd'); await b.click('#gkClose'); await sleep(200); await b.click('#gkMiniX'); await b.click('[data-row=s1e3] [data-ep-play]'); await playing(b); eq('닫은 회차의 이번 화 끝은 다음에 붙지 않음', await b.evaluate(() => __ksbTimer.active), false);
    return b;
  },
  async 'M07 다른 회차를 듣던 탭의 새로고침'() {
    const a = await open('#myth'); await play(a, 's1e1'); const b = await a.context().newPage(); await b.goto(HOME + '#myth'); await ready(b); await play(b, 's1e2'); await sleep(200);
    await b.click('#gkOpen'); await b.click('#gkTmBtn'); await b.click('#gkTmBtn'); await b.click('#gkTmEnd'); await sleep(200); const saved = await ls(b, 'ksb-timer');
    await a.reload(); await ready(a); await sleep(200);
    eq('듣는 탭의 이번 화 끝 유지', [await ls(b, 'ksb-timer') === saved, await b.evaluate(() => [__ksbTimer.active, __ksbTimer.mode]), await a.evaluate(() => [PL.ep.id, __ksbTimer.active])], [true, [true, 'end'], ['s1e1', false]]);
    await b.bringToFront(); await toEnd(b); eq('그 회차 끝에서 정지', [(await snd(b)).id, (await snd(b)).paused], ['s1e2', true]); return b;
  },
  async 'M03 마지막에서 재청취가 남음'() {
    const q = QUEUE.myth, l = q.at(-1).id, p = await open('#myth', { seed: { ...done(ids(q)), 'gk-pos-s1e2': '30' } });
    await p.evaluate(x => selectEp(P.byId.get(x), true, true), l); await playing(p); await toEnd(p); ok('문구', /듣던 이야기가 남아 있어요/.test(await text(p, '#gkToast')), await text(p, '#gkToast'));
    eq('카드는 남은 이야기', await p.evaluate(() => document.querySelector('[data-fk=top-open]').dataset.cont), 's1e2'); return p;
  },
  async 'M05 bfcache'() {
    const b2 = await chromium.launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'] }), keep = browser; browser = b2;
    try {
      const p = await open('#myth'); await play(p, 's1e1'); await p.evaluate(() => { window.__mark = 1; }); await p.click('#gkOpen'); await p.evaluate(u => { location.href = u; }, BASE + '/tools/podcast-tests/blank.html'); await p.waitForURL(/blank/); await sleep(300);
      await p.evaluate(() => history.back()); await p.waitForURL(/index/); await sleep(500);
      if (!await p.evaluate(() => window.__mark)) { console.log('  Not checked — 이 브라우저가 bfcache를 쓰지 않음'); return; }
      const s = await snd(p); eq('멈춘 채 그 화면으로', [s.id, s.paused, (await st(p)).split(' ')[0]], ['s1e1', true, 'player']); await back(p); eq('그 뒤 Back', await st(p), '- pod myth S1 mini');
    } finally { browser = keep; await b2.close(); }
  },
  async 'M02 색 대비'() {
    const p = await open('#myth', { seed: { ...done(['s1e2']), 'gk-pos-s1e3': '90', 'ksb-last-ep': 's1e3' } });
    const low = () => p.evaluate(() => {
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number), L = c => { const v = c.slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const out = new Set();
      for (const e of document.querySelectorAll('body *')) {
        if (!e.getClientRects().length || e.closest('[inert],:disabled,script') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || getComputedStyle(e).opacity === '0') continue;
        let b = e, bg; for (; b; b = b.parentElement) { bg = rgb(getComputedStyle(b).backgroundColor); if (bg[3] !== 0 || b.id === 'gkSheet') break; }
        const sh = getComputedStyle(document.querySelector('#gkSheet')).getPropertyValue('--tint'); if (b && b.id === 'gkSheet' || !b) bg = b ? rgb(sh.includes('rgb') ? sh : 'rgb(243,239,231)') : [247, 249, 252];
        const [x, y] = [L(rgb(getComputedStyle(e).color)), L(bg)].sort((a, b) => b - a), r = (x + .05) / (y + .05); if (r < 4.5) out.add((e.id || e.className || e.tagName) + ' ' + r.toFixed(2));
      } return [...out]; });
    eq('목록', await low(), []); await p.click('[data-row=s1e4] .ep-open'); await sleep(200); eq('소개', await low(), []); await p.click('#epGo'); await playing(p); await sleep(300); eq('재생 화면', await low(), []); await p.click('#gkScrBtn'); await p.waitForSelector('.say'); eq('대본', await low(), []); return p;
  },
  async 'M08 표지 요청'() {
    const req = new Set(), size = []; const p = await open('#myth', { route: p => { p.on('request', r => { if (/classical-mythology\/.*\.(webp|png|jpe?g)/.test(r.url())) req.add(r.url()); }); p.on('requestfinished', r => { if (/classical-mythology\/.*\.(webp|png|jpe?g)/.test(r.url())) size.push(r.sizes().then(x => x.responseBodySize)); }); } }); await sleep(500);
    console.log('  측정 390×844 신화 첫 화면 — 표지 ' + req.size + '건, ' + (await Promise.all(size)).reduce((a, b) => a + b, 0) + 'B, 문서 높이 ' + await p.evaluate(() => document.documentElement.scrollHeight) + 'px');
    const s1 = QUEUE.myth.filter(e => mythKey(e)[0] === 1 && e.cover).length; ok('고른 시즌 표지만', req.size > 0 && req.size <= s1, { req: req.size, s1 });
    const q = await open('#myth', { route: p => p.route('**/classical-mythology/**/*.{webp,png,jpg}', r => r.abort()) }); await sleep(300);
    eq('표지 오류는 이모지로', await q.$$eval('[data-row] img', l => l.filter(i => i.getBoundingClientRect().top < innerHeight && !i.naturalWidth && i.complete).length), 0);
    await q.context().close(); return p;
  },
  async 'M02 화면 크기'() {
    for (const [w, h] of [[320, 568], [360, 640], [390, 700], [390, 844], [412, 915], [844, 390]]) {
      const p = await open('#folktales', { w, h }); const S = w + 'x' + h;
      const small = () => p.evaluate(() => [...document.querySelectorAll('button,a,input')].filter(e => { const r = e.getBoundingClientRect(); return e.getClientRects().length && !e.closest('[inert]') && (r.height < 43.9 || r.width < 43.9); }).map(e => e.id || e.className || e.textContent));
      const wide = () => p.evaluate(() => [document.documentElement, ...document.querySelectorAll('#gkSheet,#gkPlayerMain,.plbody,#epBody,#gkScr')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.id || e.tagName));
      eq(S + ' 목록', [await small(), await wide()], [[], []]);
      await p.click('[data-row=wf-very-busy-fairies] .ep-open'); await sleep(150); eq(S + ' 소개', [await small(), await wide()], [[], []]);
      await p.click('#epGo'); await playing(p); eq(S + ' 재생 화면', [await small(), await wide()], [[], []]);
      const c = await p.$eval('#gkLargeArt', e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }); ok(S + ' 표지 3:4', Math.abs(c[0] / c[1] - .75) < .01 && c[0] >= 150, c);
      if (w === 390 && h === 844) eq('390×844 표지', c.map(Math.round), [350, 467]);
      if (h >= 640) ok(S + ' 아래 줄이 화면 안', await p.$eval('#gkScrBtn', e => e.getBoundingClientRect().bottom <= innerHeight));
      else { await p.$eval('#gkScrBtn', e => e.scrollIntoView()); ok(S + ' 아래 줄 스크롤 접근', await p.$eval('#gkScrBtn', e => e.getBoundingClientRect().bottom <= innerHeight + 1)); }
      await p.click('#gkScrBtn'); await p.waitForSelector('.say'); eq(S + ' 대본', [await small(), await wide()], [[], []]); await p.context().close();
    }
  },
  async 'M02 큰 글자'() {
    for (const k of [1.3, 2]) for (const [w, h] of [[360, 640], [390, 844]]) {
      const p = await open('#myth', { w, h }), S = w + ' ' + k * 100 + '%'; await play(p, 's2e1'.replace('2', '1'));
      const grow = () => p.evaluate(k => { for (const e of document.querySelectorAll('body *')) if (!e.dataset.big) { e.dataset.big = getComputedStyle(e).fontSize; } for (const e of document.querySelectorAll('[data-big]')) e.style.fontSize = parseFloat(e.dataset.big) * k + 'px'; }, k);
      const wide = () => p.evaluate(() => [document.documentElement, ...document.querySelectorAll('#gkPlayerMain,.plbody,#epBody,#gkScr')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.id || e.className || e.tagName));
      await p.click('#gkMiniPP'); await sleep(300); await grow(); ok(S + ' 목록 확대 적용', await p.$eval('.ep b', (e, k) => parseFloat(getComputedStyle(e).fontSize) === 15 * k, k)); eq(S + ' 목록', await wide(), []); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + S + '-a.png' });
      await p.click('#gkOpen'); await sleep(200); eq(S + ' 재생 화면', await wide(), []); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + S + '-b.png' });
      eq(S + ' 조작 접근', await p.evaluate(() => [...document.querySelectorAll('#gkPlayerMain button,#gkSeek')].filter(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(t && (e === t || e.contains(t))) && !e.disabled; }).map(e => e.id)), []);
      await p.click('#gkScrBtn'); await sleep(300); await grow(); eq(S + ' 대본', await wide(), []); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + S + '-c.png' }); await p.context().close();
    }
  },
  async 'M10 동화 회귀'() {
    const p = await open('#science'); ok('동화 주제 링크', await p.$eval('.filter[data-f=science]', e => e.getAttribute('aria-pressed') === 'true'));
    await p.click('.filter[data-f=habit]'); ok('주소', p.url().endsWith('#habit')); await p.click('#searchToggle'); await p.fill('#q', '자전거'); eq('동화 검색', await p.$$eval('#books .book', l => l.length), 1);
    await p.click('#books .book'); await p.waitForLoadState(); await p.goBack(); await ready(p);
    eq('동화에서 돌아오기', [await st(p), await p.inputValue('#q'), (await p.$$('#books .book')).length], ['- books - - -', '자전거', 1]);
    await p.fill('#q', ''); await p.click('#shuffle'); await p.click('#sortToggle'); await p.selectOption('#sort', 'name'); ok('정렬', (await p.$$('#books .book')).length > 1);
    await p.click('#navHome'); ok('이어보기 카드', await p.$eval('#contRead', e => !e.hidden)); eq('콘솔 오류', p.errs, []); return p;
  },
};

(async () => {
  browser = await chromium.launch();
  for (const name in T) {
    if (ONLY && !name.includes(ONLY)) continue;
    const f0 = fails; console.log('· ' + name);
    try { const p = await T[name](); if (p) await p.context().close(); } catch (e) { fails++; console.log('  FAIL 예외 — ' + String(e.stack).split('\n').slice(0, 9).join('\n    ')); }
    if (fails === f0) console.log('  통과');
  }
  await browser.close(); console.log(`\n확인 ${passes + fails}건 중 통과 ${passes}, 실패 ${fails}`); process.exit(fails ? 1 : 0);
})();

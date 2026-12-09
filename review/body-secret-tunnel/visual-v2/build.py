#!/usr/bin/env python3
"""《몸속 비밀 터널》 시각 개정 v2 읽기 검토판 생성기.

공개본(books/body-secret-tunnel.html)과 개정 원고(docs/body-secret-tunnel/manuscript.md)를
읽기만 하고, 이 폴더의 index.html 하나를 만든다. 공개 HTML·MP3·매니페스트·어댑터는 건드리지 않는다.

- 본문: 개정 원고(manuscript.md)의 문단으로 교체한다.
- 음성: 연결하지 않는다. 읽기 방식(세로/페이지) 전환만 쓰도록 낭독 매니페스트의 장면을 비운다.
- 삽화: 새 삽화 대상(P02·P03·P04·P06·P08·P11)은 GPT 승인 원본이 오기 전까지 4:3 임시 자리로 둔다.
  승인 원본은 assets/pNN.webp 로 두면 임시 자리 대신 그 그림을 넣는다.
- 상상 지도: P04·P06·P08에 같은 모양·위치로 넣는다(출발 → 코 뒤쪽 → 이관 입구).
- 범례: P05·P07·P09 카드 아래에 번호별 HTML 범례를 넣는다.

사용: python3 -I review/body-secret-tunnel/visual-v2/build.py  (저장소 루트에서)
"""
import base64
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
SRC = ROOT / "books/body-secret-tunnel.html"
MS = ROOT / "docs/body-secret-tunnel/manuscript.md"
OUT = HERE / "index.html"
ASSETS = HERE / "assets"

# 새 삽화를 받을 장면(쪽 번호)과 그림 방향 요약(visual-revision-v2.md 표에서 옮김)
PENDING = {
    2: "코를 푼 직후 귀의 느낌에 놀라는 루아. 얼굴과 두 손 3/4 근접, 코 밑 휴지와 귀 바깥의 손을 떨어뜨림.",
    3: "아빠가 눈높이를 맞추고, 루아가 하품하는 순간. 휴지통 없음.",
    4: "배가 출발하고 공기 친구가 합류. 배와 루아를 앞쪽에 크게.",
    6: "배 앞에 조금 열린 둥근 문. 배는 문 앞에 멈추고 공기 친구만 지나감.",
    8: "같은 지점에서 큰 물결에 배가 흔들림. 공기 친구의 기울기 강조.",
    11: "코와 두 손 3/4 근접. 한쪽 콧구멍을 누르는 손과 열린 쪽 아래 휴지를 든 손을 구분.",
}

MAP_STEPS = ["출발", "코 뒤쪽", "이관 입구"]
MAP_PAGES = {4: 0, 6: 2, 8: 2}  # 쪽 → 현재 위치 인덱스. P06·P08은 같은 위치.

LEGENDS = {
    5: {
        "title": "그림 속 번호",
        "items": ["눈 안쪽의 작은 구멍", "비루관", "코 안쪽 아래"],
    },
    7: {
        "title": "그림 속 번호",
        "items": ["귓구멍에서 들어오는 길", "고막", "중이", "이관", "코 뒤쪽(비인두)", "코 안"],
    },
    9: {
        "title": "그림 속 번호",
        "note": "두 그림 모두 왼쪽부터 중이 · 이관 · 코 뒤쪽이에요.",
        "items": ["평소", "감기에 걸렸을 때",
                  "이관 주변이 부을 수 있어요.",
                  "중이에 액체가 고일 수 있어요."],
    },
}

CIRCLED = "①②③④⑤⑥⑦⑧⑨"

CSS = """
.review-banner{max-width:1100px;margin:10px auto;padding:10px 16px;background:#fff3c4;border:1px solid #e0c25a;border-radius:12px;color:#4a3b10;font-size:15px;line-height:1.5}
.art-slot{display:flex;flex-direction:column;justify-content:center;gap:.4em;aspect-ratio:4/3;width:100%;padding:6%;background:repeating-linear-gradient(135deg,#efe6d6 0 14px,#e7dcc8 14px 28px);color:#4a3e2c;text-align:center;font-size:16px;line-height:1.5}
.art-slot strong{font-size:18px}
.imagine-map{margin:0;padding:10px 12px 12px;background:#fdf6ff;border-top:1px solid #e3d2ea;color:#3b2a45;font-size:16px;line-height:1.4}
.imagine-map .map-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 8px;font-size:16px;font-weight:800}
.imagine-map .map-title small{font-size:14px;font-weight:600;color:#5d4a69}
.imagine-map ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr auto 1fr auto 1fr;align-items:stretch;gap:4px}
.imagine-map li{min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;text-align:center;padding:6px 2px;border:2px dashed #b9a3c6;border-radius:12px;background:#fff;word-break:keep-all}
.imagine-map li .dot{width:14px;height:14px;border-radius:50%;border:2px solid #6c4f7d;background:#fff;margin-bottom:4px}
.imagine-map li[aria-current=step]{border:3px solid #684275;background:#f1e3f7;font-weight:800}
.imagine-map li[aria-current=step] .dot{background:#684275}
.imagine-map .here{display:block;margin-top:4px;padding:1px 8px;border-radius:10px;background:#684275;color:#fff;font-size:14px;font-weight:800}
.imagine-map li.link{border:0;background:none;padding:0;align-self:center;color:#6c4f7d;font-size:16px;font-weight:800}
.imagine-map .link.flow{color:#b0402a;font-size:20px}
.imagine-map .flow-note{margin:8px 0 0;font-size:15px;color:#7a2f20;font-weight:700}
.card-legend{margin:.4rem 0 0;padding:0;list-style:none;font-size:16px;font-weight:600;line-height:1.5}
.card-legend li{display:flex;gap:.4em;margin:.25em 0}
.card-legend .num{flex:none;font-weight:800;color:#684275}
.legend-title{margin:.6rem 0 0;font-size:15px;font-weight:800;color:#544936}
.legend-note{margin:.3rem 0 0;font-size:15px;font-weight:600}
@media print{.review-banner{display:none}.art-slot{font-size:11pt}.imagine-map{break-inside:avoid}}
"""


def parse_manuscript():
    text = MS.read_text(encoding="utf-8")
    pages = {}
    for m in re.finditer(r"^## P(\d\d) \| (.+?) \| .+?\n(.*?)(?=^## |\Z)", text, re.S | re.M):
        paras = [p.strip() for p in m.group(3).strip().split("\n") if p.strip()]
        pages[int(m.group(1))] = (m.group(2).strip(), paras)
    if sorted(pages) != list(range(1, 13)):
        sys.exit(f"원고 쪽 번호가 12개가 아님: {sorted(pages)}")
    return pages


def map_html(page):
    cur = MAP_PAGES[page]
    parts = []
    for i, name in enumerate(MAP_STEPS):
        if i:
            flow = page == 8 and i == 2
            parts.append(f'<li class="link{" flow" if flow else ""}" aria-hidden="true">{"⇒" if flow else "→"}</li>')
        attr = ' aria-current="step"' if i == cur else ""
        here = '<span class="here">지금 여기</span>' if i == cur else ""
        parts.append(f'<li{attr}><span class="dot" aria-hidden="true"></span>{name}{here}</li>')
    note = ""
    if page == 8:
        note = '<p class="flow-note">⇒ 센 콧바람이 코 뒤쪽에서 이관 입구 쪽으로 밀려요.</p>'
    return (f'<nav class="imagine-map" aria-label="상상 지도, 지금 위치: {MAP_STEPS[cur]}" data-map-page="{page}">'
            f'<p class="map-title">상상 지도 <small>지금: {MAP_STEPS[cur]}</small></p>'
            f'<ol>{"".join(parts)}</ol>{note}</nav>')


def legend_html(page):
    lg = LEGENDS[page]
    items = "".join(f'<li><span class="num" aria-hidden="true">{CIRCLED[i]}</span><span>{html.escape(t)}</span></li>'
                    for i, t in enumerate(lg["items"]))
    note = f'<p class="legend-note">{html.escape(lg["note"])}</p>' if lg.get("note") else ""
    return f'<p class="legend-title">{lg["title"]}</p>{note}<ol class="card-legend" data-legend-page="{page}">{items}</ol>'


def art_slot(page, title):
    approved = ASSETS / f"p{page:02d}.webp"
    if approved.exists():
        b64 = base64.b64encode(approved.read_bytes()).decode()
        return None, f'data:image/webp;base64,{b64}'
    return (f'<div class="art-slot" role="img" aria-label="{page}쪽 새 삽화 자리(승인 대기)">'
            f'<strong>{page}쪽 새 삽화 자리</strong><span>GPT 승인 원본 대기 · 4:3</span>'
            f'<span>{html.escape(PENDING[page])}</span></div>'), None


def build():
    src = SRC.read_text(encoding="utf-8")
    pages = parse_manuscript()

    # 1) 낭독 매니페스트의 장면을 비워 음성 연결을 끊는다(읽기 방식 전환은 유지).
    m = re.search(r'(<script type="application/json" id="narration-manifest"[^>]*>)(.*?)(</script>)', src, re.S)
    man = json.loads(m.group(2))
    man["scenes"] = []
    man["review_status"] = "review_no_audio"
    src = src[:m.start()] + m.group(1) + json.dumps(man, ensure_ascii=False) + m.group(3) + src[m.end():]

    # 2) 장면별 교체
    def fix_section(sm):
        sec = sm.group(0)
        page = int(sm.group(1)) + 1
        title, paras = pages[page]
        story = "".join(f"<p>{html.escape(p, quote=False)}</p>" for p in paras)
        sec, n = re.subn(r'<div class="story">.*?</div>', f'<div class="story">{story}</div>', sec, count=1, flags=re.S)
        assert n == 1, page
        if page in PENDING:
            slot, data = art_slot(page, title)
            if slot:
                sec = re.sub(r'<img [^>]*>', slot, sec, count=1)
            else:
                sec = re.sub(r'src="data:image/[^"]+"', f'src="{data}"', sec, count=1)
        if page in MAP_PAGES:
            sec = re.sub(r'(<div class="illustration">.*?)(</div><div class="copy">)',
                         lambda x: x.group(1) + map_html(page) + x.group(2), sec, count=1, flags=re.S)
        if page in LEGENDS:
            sec = re.sub(r'(<figcaption>.*?)(</figcaption>)',
                         lambda x: x.group(1) + legend_html(page) + x.group(2), sec, count=1, flags=re.S)
        return sec

    src, n = re.subn(r'<section class="spread[^"]*" id="scene(\d+)">.*?</section>', fix_section, src, flags=re.S)
    assert n == 12, n

    # 3) 표시 문구·제목·스타일
    src = src.replace('<p class="release-pilot">AI 음성 · 낭독 시범</p>',
                      '<p class="review-banner" role="note">검토판 · 시각 개정 v2 · 음성 없음 · 공개본 아님. '
                      '빗금 칸은 GPT 승인 전 새 삽화 자리입니다.</p>')
    src = src.replace("<title>몸속 비밀 터널</title>", "<title>[검토판] 몸속 비밀 터널 · 시각 개정 v2</title>")
    src = src.replace('<meta name="viewport"', '<meta name="robots" content="noindex"><meta name="viewport"', 1)
    src = src.replace("</head>", f"<style>{CSS}</style></head>", 1)
    # 공통 플레이어 코드는 바이트 그대로 두고, 검토판 위치에서 책장으로 가는 링크만 뒤에서 고친다.
    fix = ('<script>(function(){var a=document.querySelector(".nar-home");'
           'if(a)a.setAttribute("href","../../../index.html")})();</script>')
    src = src.replace("</body>", fix + "</body>", 1)

    assert ".mp3" not in src and "audio/body-secret-tunnel" not in src, "음성 경로가 남아 있음"
    OUT.write_text(src, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} {OUT.stat().st_size:,}B")


if __name__ == "__main__":
    build()

#!/usr/bin/env python3
"""《몸속 비밀 터널》 시각 개정 v2 읽기 검토판 생성기.

공개본(books/body-secret-tunnel.html)과 개정 원고(docs/body-secret-tunnel/manuscript.md)를
읽기만 하고, 이 폴더의 index.html 하나를 만든다. 공개 HTML·MP3·매니페스트·어댑터는 건드리지 않는다.

- 본문: 개정 원고(manuscript.md)의 문단으로 교체한다.
- 음성: 연결하지 않는다. 읽기 방식(세로/페이지) 전환만 쓰도록 낭독 매니페스트의 장면을 비운다.
- 삽화: GPT 인계 원본(assets/body-secret-tunnel/visual-v2/pNN.webp, 800×600) 8장을 같은 쪽에 넣는다.
  A/B 장면 6장은 공개본 장면과 같은 576×432로 줄여 WebP q75로 다시 저장(이 폴더 assets/),
  P07·P09 도해는 글자가 흐려지지 않게 원본 바이트를 그대로 쓴다. `--encode`로 축소본을 다시 만든다.
- 상상 지도: P04·P06·P08 그림 바로 위 별도 줄에 같은 모양으로 넣는다(출발 → 코 뒤쪽 → 이관 입구).
- 범례: P05·P07·P09 카드 아래에 번호별 HTML 범례를 넣는다.

사용: python3 -I review/body-secret-tunnel/visual-v2/build.py [--encode]  (저장소 루트에서)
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
HANDOFF = ROOT / "assets/body-secret-tunnel/visual-v2"
SCENES = (2, 3, 4, 6, 8, 11)   # 축소 재인코딩
DIAGRAMS = (7, 9)              # 원본 그대로
SCENE_SIZE, SCENE_Q = (576, 432), 75

# 5·7·9쪽 발견 노트 모바일 배치(도해 위·한글 설명 아래). GPT 승인 원본이 오기 전에는 현재 카드에서
# 도해 부분만 잘라 4:3으로 여백을 채운 임시본을 쓴다. 카드 속 설명·범례 글자는 잘라 내고 HTML로 읽힌다.
CARD_Q = 92
CARD_CROPS = {
    5: [("p05-diagram", (25, 80, 375, 370))],
    7: [("p07-diagram", (30, 95, 465, 460))],
    9: [("p09-normal", (46, 125, 386, 365)), ("p09-cold", (412, 125, 752, 365))],  # 같은 크기 → 같은 배율
}
CARD_ALTS = {
    9: ["① 평소. 왼쪽부터 중이, 이관, 코 뒤쪽. 이관은 닫혀 있어요.",
        "② 감기에 걸렸을 때. ③ 코 뒤쪽 이관 입구 주변이 부어 있고, ④ 중이에 파란 액체가 고여 있어요."],
}

# 새 그림 alt(초안, GPT가 바꿀 수 있음). P07·P09는 공개본 alt(번호 목록)를 유지한다.
ALTS = {
    2: "휴지를 가슴 앞에 든 채 다른 손을 귀 바깥에 대고 놀란 루아",
    3: "아빠 곁에서 크게 하품하는 루아",
    4: "상상 속 동굴 물길에서 종이배를 타고 출발하는 루아와 공기 친구 둘",
    6: "조금 열린 둥근 문 앞에 멈춘 종이배와, 문 안으로 들어가는 작은 공기 친구",
    8: "물결에 흔들리는 종이배와 같은 쪽으로 기운 공기 친구 둘, 뒤쪽의 둥근 문",
    11: "한 손가락으로 한쪽 콧구멍을 누르고 다른 손으로 휴지를 받친 루아",
}

MAP_STEPS = ["출발", "코 뒤쪽", "이관 입구"]
MAP_PAGES = {4: 0, 6: 2, 8: 2}  # 쪽 → 현재 위치 인덱스. P06·P08은 같은 위치.

LEGENDS = {
    5: {
        "title": "그림 속 번호",
        "items": ["눈 안쪽의 작은 구멍", "비루관", "코 안쪽 아래"],
        "after": "파란 화살표를 따라 눈물의 길을 찾아봐요.",
    },
    7: {
        "title": "그림 속 번호",
        "items": ["귓구멍에서 들어오는 길", "고막", "중이", "이관", "코 뒤쪽(비인두)", "코 안"],
        "swatch": {0: "#c26f74", 2: "#fdf2c5", 3: "#5fa898"},
        "after": "그림은 몸속 구조를 쉽게 보여 주도록 그린 단면 개념도예요.",
    },
    9: {
        "title": "그림 속 번호",
        "note": "두 그림 모두 왼쪽부터 중이 · 이관 · 코 뒤쪽이에요.",
        "swatch": {3: "#54b2cb"},
        "after": "파란색은 중이에 고일 수 있는 액체예요.",
        "items": ["평소: 이관은 보통 닫혀 있어요. 하품하거나 침을 삼키면 잠깐 열려요.", "감기에 걸렸을 때",
                  "이관 주변이 부을 수 있어요.",
                  "중이에 액체가 고일 수 있어요."],
    },
}

CIRCLED = "①②③④⑤⑥⑦⑧⑨"

CSS = """
.review-banner{max-width:1100px;margin:10px auto;padding:10px 16px;background:#fff3c4;border:1px solid #e0c25a;border-radius:12px;color:#4a3b10;font-size:15px;line-height:1.5}
.imagine-map{margin:0;padding:6px 10px 8px;background:#fdf6ff;border-bottom:1px solid #e3d2ea;color:#3b2a45;font-size:16px;line-height:1.4}
.imagine-map .map-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 4px;font-size:16px;font-weight:800}
.imagine-map .map-title small{font-size:14px;font-weight:600;color:#5d4a69}
.imagine-map ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr auto 1fr auto 1fr;align-items:center;gap:4px}
.imagine-map li{min-width:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 6px;text-align:center;padding:4px 2px;border:2px dashed #b9a3c6;border-radius:12px;background:#fff;word-break:keep-all}
.imagine-map li .dot{width:14px;height:14px;border-radius:50%;border:2px solid #6c4f7d;background:#fff;flex:none}
.imagine-map li[aria-current=step]{border:3px solid #684275;background:#f1e3f7;font-weight:800}
.imagine-map li[aria-current=step] .dot{background:#684275}
.imagine-map .here{display:block;flex-basis:100%;max-width:max-content;padding:1px 8px;border-radius:10px;background:#684275;color:#fff;font-size:14px;font-weight:800}
.imagine-map li.link{border:0;background:none;padding:0;align-self:center;color:#6c4f7d;font-size:16px;font-weight:800}
.imagine-map .link.flow{color:#b0402a;font-size:20px}
.imagine-map .flow-note{margin:8px 0 0;font-size:15px;color:#7a2f20;font-weight:700}
.card-legend{margin:.4rem 0 0;padding:0;list-style:none;font-size:16px;font-weight:600;line-height:1.5}
.card-legend li{display:flex;gap:.4em;margin:.25em 0}
.card-legend .num{flex:none;font-weight:800;color:#684275}
.card-legend .sw{flex:none;width:.9em;height:.9em;margin-top:.3em;border-radius:3px;border:1px solid #7a6a55}
.legend-title{margin:.6rem 0 0;font-size:15px;font-weight:800;color:#544936}
.legend-note{margin:.3rem 0 0;font-size:15px;font-weight:600}
.card-art{display:grid;gap:8px;background:#fff8ec}
.card-art img{display:block;width:100%;height:auto;aspect-ratio:4/3;margin:0 auto;max-width:min(760px,calc((100svh - 140px) * 4 / 3))}
.card-art.compare{padding:8px}
@media(min-width:600px){.card-art.compare{grid-template-columns:1fr 1fr}}
@media print{.review-banner{display:none}.imagine-map{break-inside:avoid}}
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
    sw = lg.get("swatch", {})
    items = "".join(f'<li><span class="num" aria-hidden="true">{CIRCLED[i]}</span>'
                    + (f'<span class="sw" style="background:{sw[i]}" aria-hidden="true"></span>' if i in sw else "")
                    + f'<span class="txt">{html.escape(t)}</span></li>'
                    for i, t in enumerate(lg["items"]))
    note = f'<p class="legend-note">{html.escape(lg["note"])}</p>' if lg.get("note") else ""
    after = f'<p class="legend-note">{html.escape(lg["after"])}</p>' if lg.get("after") else ""
    return f'<p class="legend-title">{lg["title"]}</p>{note}<ol class="card-legend" data-legend-page="{page}">{items}</ol>{after}'


def encode_scenes():
    from PIL import Image  # --encode 때만 필요
    ASSETS.mkdir(exist_ok=True)
    for page in SCENES:
        im = Image.open(HANDOFF / f"p{page:02d}.webp").convert("RGB").resize(SCENE_SIZE, Image.LANCZOS)
        im.save(ASSETS / f"p{page:02d}.webp", "WEBP", quality=SCENE_Q, method=6)


def card_source(page):
    from PIL import Image
    import io
    if page == 5:  # 공개본에 들어 있는 5쪽 카드
        m = re.search(r'id="scene4".*?data:image/webp;base64,([A-Za-z0-9+/=]+)', SRC.read_text(encoding="utf-8"), re.S)
        return Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGB")
    return Image.open(HANDOFF / f"p{page:02d}.webp").convert("RGB")


def encode_cards():
    from PIL import Image
    ASSETS.mkdir(exist_ok=True)
    for page, crops in CARD_CROPS.items():
        im = card_source(page)
        for name, (x0, y0, x1, y1) in crops:
            c = im.crop((x0, y0, x1, y1))
            w, h = c.size
            W, H = max(w, round(h * 4 / 3)), max(h, round(w * 3 / 4))
            bg = Image.new("RGB", (W, H), im.getpixel((x0 + 3, y0 + 3)))
            bg.paste(c, ((W - w) // 2, (H - h) // 2))
            bg.save(ASSETS / f"{name}.webp", "WEBP", quality=CARD_Q, method=6)


def card_art(sec, page):
    crops = CARD_CROPS[page]
    old_alt = re.search(r'<figure[^>]*>\s*<img [^>]*alt="([^"]*)"', sec).group(1)
    alts = CARD_ALTS.get(page, [old_alt])
    imgs = []
    for (name, _), alt in zip(crops, alts):
        data = (ASSETS / f"{name}.webp").read_bytes()
        w, h = webp_size(data)
        imgs.append(f'<img width="{w}" height="{h}" loading="lazy" alt="{html.escape(alt)}" '
                    f'data-card="{name}" src="data:image/webp;base64,{base64.b64encode(data).decode()}">')
    cls = "card-art compare" if len(imgs) > 1 else "card-art"
    sec, n = re.subn(r'(<figure[^>]*>)\s*<img [^>]*>', lambda m: m.group(1) + f'<div class="{cls}">{"".join(imgs)}</div>', sec, count=1)
    assert n == 1, page
    return sec


def image_for(page):
    path = (ASSETS if page in SCENES else HANDOFF) / f"p{page:02d}.webp"
    data = path.read_bytes()
    # WebP VP8/VP8L/VP8X 헤더에서 크기 읽기(Pillow 없이)
    w, h = webp_size(data)
    return path, data, w, h


def webp_size(b):
    kind = b[12:16]
    if kind == b"VP8 ":
        return int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF
    if kind == b"VP8L":
        v = int.from_bytes(b[21:25], "little")
        return (v & 0x3FFF) + 1, ((v >> 14) & 0x3FFF) + 1
    if kind == b"VP8X":
        return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    raise ValueError("WebP 아님")


def replace_img(sec, page):
    _, data, w, h = image_for(page)
    src = "data:image/webp;base64," + base64.b64encode(data).decode()

    def sub(m):
        tag = m.group(0)
        alt = html.escape(ALTS[page]) if page in ALTS else re.search(r'alt="([^"]*)"', tag).group(1)
        lazy = ' loading="lazy"' if 'loading="lazy"' in tag else ""
        return f'<img width="{w}" height="{h}"{lazy} alt="{alt}" src="{src}">'
    sec, n = re.subn(r"<img [^>]*>", sub, sec, count=1)
    assert n == 1, page
    return sec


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
        if page in CARD_CROPS:
            sec = card_art(sec, page)
        elif page in SCENES or page in DIAGRAMS:
            sec = replace_img(sec, page)
        if page in MAP_PAGES:
            sec, n = re.subn(r'<div class="illustration">', lambda x: x.group(0) + map_html(page), sec, count=1)
            assert n == 1, page
        if page in LEGENDS:
            sec = re.sub(r'(<figcaption>.*?)(</figcaption>)',
                         lambda x: x.group(1) + legend_html(page) + x.group(2), sec, count=1, flags=re.S)
        return sec

    src, n = re.subn(r'<section class="spread[^"]*" id="scene(\d+)">.*?</section>', fix_section, src, flags=re.S)
    assert n == 12, n

    # 3) 표시 문구·제목·스타일
    src = src.replace('<p class="release-pilot">AI 음성 · 낭독 시범</p>',
                      '<p class="review-banner" role="note">검토판 · 시각 개정 v2 · 음성 없음 · 공개본 아님. '
                      'P02·P03·P04·P06·P07·P08·P09·P11은 GPT 인계 후보 삽화(c247995)입니다.</p>')
    src = src.replace("<title>몸속 비밀 터널</title>", "<title>[검토판] 몸속 비밀 터널 · 시각 개정 v2</title>")
    src = src.replace('<meta name="viewport"', '<meta name="robots" content="noindex"><meta name="viewport"', 1)
    src = src.replace("</head>", f"<style>{CSS}</style></head>", 1)
    # 공통 플레이어 코드는 바이트 그대로 두고, 검토판 위치에서 책장으로 가는 링크만 뒤에서 고친다.
    fix = ('<script>(function(){var a=document.querySelector(".nar-home");'
           'if(a)a.setAttribute("href","../../../index.html")})();</script>')
    src = src.replace("</body>", fix + "</body>", 1)
    head, sep, tail = src.partition("<!--narration:begin-->")
    src = head.replace('href="../index.html"', 'href="../../../index.html"') + sep + tail

    assert ".mp3" not in src and "audio/body-secret-tunnel" not in src, "음성 경로가 남아 있음"
    OUT.write_text(src, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)} {OUT.stat().st_size:,}B")


if __name__ == "__main__":
    if "--encode" in sys.argv:
        encode_scenes()
        encode_cards()
    build()

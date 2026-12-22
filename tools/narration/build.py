"""낭독 플레이어를 책 HTML에 삽입한다(기본 동작은 추가 전용).

삽입 블록은 두 곳뿐이다: </head> 앞의 <style>, </body> 앞의 manifest JSON + 압축된 player.js.
기존 본문·삽화·스크립트는 바꾸지 않으며, 마커 사이를 지우면 원본 바이트와 같아진다(verify.py가 검사).
다시 실행하면 기존 블록을 지우고 새로 넣는다(중복 삽입 방지). 플레이어 버전은 manifest의 player_version과 일치해야 동작한다.

사용(저장소 루트):
  낭독 포함: python tools/narration/build.py --adapter tools/narration/adapters/electric-eel.json --review-status pilot_unlistened
  읽기 방식만(템플릿·음성 준비 전): python tools/narration/build.py --modes-only --html templates/storybook.html --book-id template
  플레이어 코드만 갱신(본문·manifest 내용·사이드카 유지): python tools/narration/build.py --refresh books/*.html templates/storybook.html
요건: beautifulsoup4(공용 모듈), Node/npx(terser로 player.js 압축)
"""
import argparse
import html as htmllib
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
HASH_LEN = 16
STYLE_BEGIN, STYLE_END = "<!--narration:style:begin-->", "<!--narration:style:end-->"
BODY_BEGIN, BODY_END = "<!--narration:begin-->", "<!--narration:end-->"
BLOCK_RE = re.compile(r"(%s.*?%s|%s.*?%s)" % (re.escape(STYLE_BEGIN), re.escape(STYLE_END), re.escape(BODY_BEGIN), re.escape(BODY_END)), re.S)
REVIEW = ("unreviewed", "pilot_unlistened", "approved")


def strip_blocks(html):
    return BLOCK_RE.sub("", html)


def minify_js():
    src = os.path.join(HERE, "player.js")
    out = subprocess.run(["npx", "--yes", "terser@5.51.4", src, "-c", "-m", "--comments", "false"], capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit("terser 실패: " + out.stderr[-400:])
    return out.stdout.strip()


def minify_css():
    css = open(os.path.join(HERE, "player.css"), encoding="utf8").read()
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"\s*([{};,>])\s*", r"\1", css)
    return re.sub(r"\s+", " ", css).strip()


def embedded_manifest(side):
    scenes = []
    for s in side["scenes"]:
        scenes.append({
            "scene_id": s["scene_id"], "selector": s["selector"],
            "heading_selector": s["heading_selector"], "paragraph_selectors": s["paragraph_selectors"],
            "audio_url": s["audio_url"] + "?v=" + s["audio_hash"][:12],
            "duration": s["duration"], "paragraph_start_seconds": s["paragraph_start_seconds"],
            "text_hash": s["text_hash"][:HASH_LEN], "synthesis_hash": s["synthesis_hash"][:HASH_LEN],
            "audio_hash": s["audio_hash"][:HASH_LEN],
        })
    keys = ["schema_version", "player_version", "book_id", "engine", "engine_commit", "model_version", "speaker", "settings", "postprocess", "review_status"]
    m = {k: side[k] for k in keys}
    m.update({"hash_len": HASH_LEN, "container": None, "sections": None, "scenes": scenes})
    return m


def inject(html_path, man, editorial=False):
    """manifest를 만들어 style/script 블록을 책 HTML에 넣는다(기존 블록은 먼저 지운다)."""
    mjson = json.dumps(man, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    js = minify_js()
    if "</script" in js.lower():
        raise SystemExit("압축된 스크립트에 </script 문자열이 있어 삽입할 수 없음")
    css = minify_css()
    raw = open(html_path, encoding="utf8").read()
    base = strip_blocks(raw)
    if editorial and 'data-editorial="dl003"' not in base:
        raise SystemExit("DL-003 requires explicit data-editorial attribute on html")
    if base.lower().count("</head>") != 1 or base.lower().count("</body>") != 1:
        raise SystemExit("</head> 또는 </body>가 정확히 1개가 아님: 이 책은 어댑터/삽입 규칙을 따로 확정해야 함")
    h = base.lower().index("</head>")
    base = base[:h] + STYLE_BEGIN + "<style>" + css + "</style>" + STYLE_END + base[h:]
    b = base.lower().rindex("</body>")
    attrs = " data-container=\"%s\" data-sections=\"%s\"" % (htmllib.escape(man["container"], quote=True), htmllib.escape(man["sections"], quote=True))
    block = BODY_BEGIN + '<script type="application/json" id="narration-manifest"' + attrs + ">" + mjson + "</script><script>" + js + "</script>" + BODY_END
    base = base[:b] + block + base[b:]
    open(html_path, "w", encoding="utf8").write(base)
    orig = len(strip_blocks(raw).encode("utf8"))
    print(f"삽입 완료: {html_path}")
    print(f"  HTML 증가분: {len(base.encode('utf8')) - orig}B (스타일 {len(css)}B, manifest {len(mjson.encode('utf8'))}B, 스크립트 {len(js.encode('utf8'))}B)")
    print(f"  전체 크기: {orig}B -> {len(base.encode('utf8'))}B")


MANIFEST_RE = re.compile(r'(<script type="application/json" id="narration-manifest"(?:\s+[\w-]+="[^"]*")*\s*>)(.*?)(</script>)', re.S)
SCRIPT_RE = re.compile(re.escape(BODY_BEGIN) + r'(.*?</script>)<script>(.*?)</script>' + re.escape(BODY_END), re.S)
STYLE_RE = re.compile(re.escape(STYLE_BEGIN) + r'<style>(.*?)</style>' + re.escape(STYLE_END), re.S)


def refresh(html_path):
    """이미 삽입된 책의 플레이어 코드(스타일·스크립트)만 새 소스로 바꾸고 manifest는 player_version 값만 갱신한다.
    본문·삽화·음성 경로·장면 시간·검수 상태(review_status)와 사이드카 manifest는 건드리지 않는다."""
    raw = open(html_path, encoding="utf8").read()
    if raw.count(BODY_BEGIN) != 1 or raw.count(STYLE_BEGIN) != 1:
        raise SystemExit("삽입 블록이 정확히 1개가 아님: " + html_path)
    js, css = minify_js(), minify_css()
    if "</script" in js.lower():
        raise SystemExit("압축된 스크립트에 </script 문자열이 있어 삽입할 수 없음")
    out = STYLE_RE.sub(lambda m: STYLE_BEGIN + "<style>" + css + "</style>" + STYLE_END, raw, count=1)
    m = MANIFEST_RE.search(out)
    if not m:
        raise SystemExit("manifest를 찾지 못함: " + html_path)
    old = json.loads(m.group(2))
    new_json = re.sub(r'"player_version":"[^"]*"', '"player_version":"%s"' % common.PLAYER_VERSION, m.group(2), count=1)
    new = json.loads(new_json)
    old.pop("player_version", None); new.pop("player_version", None)
    if old != new:
        raise SystemExit("manifest가 버전 외에 바뀜: " + html_path)
    out = out[:m.start(2)] + new_json + out[m.end(2):]
    out = SCRIPT_RE.sub(lambda m2: BODY_BEGIN + m2.group(1) + "<script>" + js + "</script>" + BODY_END, out, count=1)
    if strip_blocks(out) != strip_blocks(raw):
        raise SystemExit("삽입 블록 밖이 바뀜: " + html_path)
    open(html_path, "w", encoding="utf8").write(out)
    print(f"플레이어 갱신: {html_path} ({len(raw.encode('utf8'))}B -> {len(out.encode('utf8'))}B)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", nargs="+", metavar="HTML", help="이미 삽입된 책의 플레이어 코드만 새로 고침(manifest는 player_version만, 사이드카는 그대로)")
    ap.add_argument("--editorial", action="store_true", help="Validate explicit DL-003 opt-in")
    ap.add_argument("--adapter", help="낭독 포함 빌드: 책 어댑터 JSON")
    ap.add_argument("--review-status", choices=REVIEW, default=None)
    ap.add_argument("--modes-only", action="store_true", help="음성 없이 읽기 방식(세로/페이지)만 삽입(템플릿·음성 준비 전 책)")
    ap.add_argument("--html", help="--modes-only일 때 대상 HTML")
    ap.add_argument("--book-id", default=None)
    ap.add_argument("--container", default="main")
    ap.add_argument("--sections", default="main > section")
    a = ap.parse_args()
    if a.refresh:
        for h in a.refresh:
            refresh(h)
        return
    if a.modes_only:
        if not a.html:
            raise SystemExit("--modes-only에는 --html이 필요함")
        man = {"schema_version": common.SCHEMA_VERSION, "player_version": common.PLAYER_VERSION,
               "book_id": a.book_id or os.path.splitext(os.path.basename(a.html))[0], "review_status": "none",
               "hash_len": HASH_LEN, "container": a.container, "sections": a.sections, "scenes": []}
        inject(a.html, man, a.editorial)
        return
    if not a.adapter:
        raise SystemExit("--adapter 또는 --modes-only가 필요함")
    ad = common.load_adapter(a.adapter)
    side_path = os.path.join(ad["audio_dir"], "manifest.json")
    side = json.load(open(side_path, encoding="utf8"))
    if a.review_status:
        side["review_status"] = a.review_status
    if side["player_version"] != common.PLAYER_VERSION:
        side["player_version"] = common.PLAYER_VERSION
    json.dump(side, open(side_path, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    man = embedded_manifest(side)
    man["container"], man["sections"] = ad["container"], ad["sections"]
    inject(ad["html"], man, a.editorial)


if __name__ == "__main__":
    main()

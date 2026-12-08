#!/usr/bin/env python3
"""EP.01 이미지 후처리·검증 (공통 플레이어와 무관한 작품 준비용 도구).

입력 폴더의 pNN.(png|jpg|jpeg|webp) -> 출력 폴더의 pNN.webp(800x600)
검사: 4:3 비율, 디코딩, SHA-256(파일)·픽셀 해시 중복, 이미지별·전체 용량 예산.
예산: 최종 HTML ≈ overhead + raw 합 × 4/3 (Base64). 기준 작품 dream-mealtime은 overhead 약 33.6KB.
사용: python3 -I tools/ep01-prep/prepare_images.py --src <원본폴더> --out <출력폴더>
원본(고해상도)은 저장소에 커밋하지 않는다.
"""
import argparse, hashlib, io, re, sys
from pathlib import Path
from PIL import Image

def encode(im, q):
    b = io.BytesIO(); im.save(b, "WEBP", quality=q, method=6); return b.getvalue()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=800); ap.add_argument("--height", type=int, default=600)
    ap.add_argument("--max-image-bytes", type=int, default=30000, help="이미지별 목표(바이트). 품질을 낮춰 맞추되 --min-quality 아래로 내리지 않는다")
    ap.add_argument("--min-quality", type=int, default=60); ap.add_argument("--start-quality", type=int, default=82)
    ap.add_argument("--overhead", type=int, default=34000, help="이미지 외 HTML(플레이어·CSS·본문·manifest) 추정 바이트")
    ap.add_argument("--max-html-bytes", type=int, default=500000)
    a = ap.parse_args()
    src, out = Path(a.src), Path(a.out); out.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in src.iterdir() if re.fullmatch(r"p\d\d\.(png|jpe?g|webp)", p.name.lower()))
    if not files: print("FAIL 입력 없음(pNN.png 형식)"); return 1
    fail = 0; rows = []; seen_f = {}; seen_px = {}; total = 0
    for p in files:
        sid = p.stem.lower()
        try: im = Image.open(p); im.load(); im = im.convert("RGB")
        except Exception as e: print(f"FAIL {sid} 디코딩 실패: {e}"); fail += 1; continue
        ratio = im.width / im.height
        if abs(ratio - 4 / 3) > 0.01: print(f"FAIL {sid} 비율 {im.width}x{im.height} (4:3 아님)"); fail += 1; continue
        im = im.resize((a.width, a.height), Image.LANCZOS)
        q = a.start_quality; data = encode(im, q)
        while len(data) > a.max_image_bytes and q > a.min_quality: q -= 3; data = encode(im, q)
        chk = Image.open(io.BytesIO(data)); chk.load()  # 출력 디코딩 검증
        fh = hashlib.sha256(data).hexdigest(); ph = hashlib.sha256(im.tobytes()).hexdigest()
        for table, h, kind in ((seen_f, fh, "파일"), (seen_px, ph, "픽셀")):
            if h in table: print(f"FAIL {sid} 중복({kind} 해시) = {table[h]}"); fail += 1
            table[h] = sid
        (out / f"{sid}.webp").write_bytes(data); total += len(data)
        over = len(data) > a.max_image_bytes
        rows.append((sid, len(data), q, fh[:10], "초과" if over else "OK"))
    for r in rows: print("%s %7d bytes q=%d sha=%s %s" % r)
    est = a.overhead + total * 4 // 3
    print(f"raw 합 {total} bytes, 추정 HTML {est} bytes (목표 {a.max_html_bytes})")
    if est > a.max_html_bytes: print("FAIL 용량 초과: 압축 대안 또는 size_exception 사유 필요"); fail += 1
    if any(r[4] == "초과" for r in rows): print("WARN 일부 이미지가 이미지별 목표 초과(최저 품질 도달)")
    return 1 if fail else 0

if __name__ == "__main__": sys.exit(main())

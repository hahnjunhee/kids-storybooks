#!/usr/bin/env python3
"""원본 WAV → 청취용 MP3(동일 기준 음량 정규화) → 블라인드 평가 HTML(단일 파일, 오디오 내장).

  python3 build_eval.py --out OUT_DIR --seed 20261210
- 원본 WAV는 변경하지 않는다. 정규화: ffmpeg loudnorm I=-18 LUFS, TP=-2, LRA=11 (단일 패스), mono, MP3 96kbps.
- 정규화 파라미터와 파일 해시는 OUT/eval/listening.json 에 기록한다.
- 모델명은 평가 중 숨긴다(Voice 1~N 별칭, 대본별 재생 순서 무작위). 정답표는 평가 완료 후에만 UI에서 공개한다.
  주의: 정답표가 HTML 소스(base64)에 들어 있어 소스를 열면 볼 수 있다. 자기 점검용 블라인드이며 암호학적 은닉이 아니다.
"""
import argparse, base64, hashlib, json, random, subprocess
from pathlib import Path

LABELS = {"melo": "MeloTTS Korean (기준선)", "qwen17": "Qwen3-TTS 1.7B Sohee", "qwen06": "Qwen3-TTS 0.6B Sohee",
          "chatterbox": "Chatterbox Multilingual ko", "supertonic": "Supertonic 3 ko"}
SCRIPTS = {
 "T01": "크리스마스가 하루 앞으로 다가왔어요. 창밖에는 작은 눈송이가 내려와요.",
 "T02": "루돌프야, 나는 너랑 별을 만들고 싶었어. 네가 그냥 가 버려서 속상했어.",
 "T03": "사각사각, 톡톡! 그림 속 친구들이 종이 밖으로 폴짝 뛰어나왔어요.",
 "T04": "이관은 코 뒤쪽과 중이를 연결하는 작은 통로예요.",
 "T05": "물은 섭씨 0도에서 얼고, 표준 대기압에서는 100도에서 끓어요.",
 "T06": "(크리스마스 동화 P07 전체 원고 — 원고 미제공으로 아직 합성하지 않음)",
}

def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--seed", type=int, default=20261210)
    ap.add_argument("--template", default=str(Path(__file__).parent / "eval_template.html"))
    a = ap.parse_args(); out = Path(a.out); ev = out / "eval"; (ev / "mp3").mkdir(parents=True, exist_ok=True)
    rnd = random.Random(a.seed)
    models = [m for m in LABELS if (out / "raw" / m / "results.json").exists()]
    order = models[:]; rnd.shuffle(order)
    alias = {m: f"Voice {i+1}" for i, m in enumerate(order)}
    clips, log = [], []
    for sid in SCRIPTS:
        for m in models:
            w = out / "raw" / m / f"{sid}.wav"
            if not w.exists():
                continue
            anon = hashlib.sha256(f"{a.seed}|{m}|{sid}".encode()).hexdigest()[:10]
            mp3 = ev / "mp3" / f"{anon}.mp3"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(w), "-af", "loudnorm=I=-18:TP=-2:LRA=11", "-ac", "1", "-b:a", "96k", str(mp3)], check=True)
            clips.append(dict(script=sid, alias=alias[m], anon=anon, audio="data:audio/mpeg;base64," + base64.b64encode(mp3.read_bytes()).decode()))
            log.append(dict(script=sid, model=m, wav_sha256=sha(w), mp3=f"eval/mp3/{anon}.mp3", mp3_sha256=sha(mp3)))
    key = {alias[m]: LABELS[m] for m in models}
    html = Path(a.template).read_text(encoding="utf-8")
    html = html.replace("/*DATA*/null", json.dumps(dict(scripts=SCRIPTS, clips=clips, seed=a.seed), ensure_ascii=False))
    html = html.replace("/*KEY*/null", json.dumps(base64.b64encode(json.dumps(key, ensure_ascii=False).encode()).decode()))
    (ev / "blind_eval.html").write_text(html, encoding="utf-8")
    (ev / "listening.json").write_text(json.dumps(dict(normalize="loudnorm I=-18 TP=-2 LRA=11 single-pass, mono, mp3 96k", seed=a.seed, files=log), ensure_ascii=False, indent=1), encoding="utf-8")
    print("clips", len(clips), "html bytes", (ev / "blind_eval.html").stat().st_size)

main()

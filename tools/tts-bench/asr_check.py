#!/usr/bin/env python3
"""보조 자동 점검(청취 대체 아님): faster-whisper(small, CPU)로 각 WAV를 받아쓰고 대본과 글자 단위 유사도를 계산한다.
누락·추가 발화 후보를 찾는 용도이며 품질 점수가 아니다. 인식 오류와 TTS 오류를 구분하지 못한다."""
import json, re, sys, difflib, subprocess
import numpy as np
from pathlib import Path
from faster_whisper import WhisperModel
out = Path(sys.argv[1]); texts = Path(sys.argv[2])
norm = lambda s: re.sub(r"[^0-9가-힣a-zA-Z]", "", s)
m = WhisperModel("small", device="cpu", compute_type="int8")
res = []
for rj in sorted((out / "raw").glob("*/results.json")):
    d = json.loads(rj.read_text(encoding="utf-8"))
    for it in d["items"]:
        if it["status"] != "ok": continue
        pcm = subprocess.run(["ffmpeg","-v","error","-i",str(out / it["file"]),"-f","f32le","-ac","1","-ar","16000","-"],capture_output=True,check=True).stdout
        segs, _ = m.transcribe(np.frombuffer(pcm, dtype=np.float32), language="ko", beam_size=5, temperature=0)
        hyp = "".join(s.text for s in segs)
        ref = (texts / f"{it['id']}.txt").read_text(encoding="utf-8").strip()
        sim = difflib.SequenceMatcher(None, norm(ref), norm(hyp)).ratio()
        res.append(dict(model=d["model"], id=it["id"], similarity=round(sim, 3), asr=hyp))
        print(d["model"], it["id"], round(sim, 3), hyp, flush=True)
(out / "asr_check.json").write_text(json.dumps(dict(whisper="faster-whisper small int8", rows=res), ensure_ascii=False, indent=1), encoding="utf-8")

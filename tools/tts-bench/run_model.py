#!/usr/bin/env python3
"""무료 한국어 TTS 실증 테스트 러너. 모델별 가상환경의 python으로 실행한다.

  <venv>/bin/python run_model.py --model qwen17 --out OUT_DIR [--texts texts] [--only T01,T02]

- 공통 대본은 texts/T*.txt. T06(크리스마스 동화 P07 전체 원고)은 texts/T06.txt가 있을 때만 합성한다.
  없으면 건너뛰고 skipped로 기록한다(다른 대본·모델로 대체하지 않는다).
- 원본 WAV는 OUT/raw/<model>/T??.wav 에 보존, 실행 기록은 OUT/raw/<model>/results.json.
- 실패는 예외 종류·메시지·traceback을 기록하고 다른 모델로 대체하지 않는다.
- 자유 사용을 위해 유료 API·원격 합성은 쓰지 않는다(모델 다운로드만 허용).
"""
import argparse, hashlib, json, os, platform, resource, sys, time, traceback
from pathlib import Path

SEED = 1234


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def rss_mb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024  # Linux: KB -> MB (프로세스 최대 상주 메모리)


def pkg_versions(names):
    from importlib import metadata
    out = {}
    for n in names:
        try:
            out[n] = metadata.version(n)
        except Exception:
            out[n] = None
    return out


# ---- 엔진 어댑터: load() -> ctx, synth(ctx, text, wav_path) -> (sample_rate, duration_sec) ----

def melo_load():
    from melo.api import TTS
    m = TTS(language="KR", device="cpu")
    return m

def melo_synth(m, text, path):
    import soundfile as sf
    spk = m.hps.data.spk2id["KR"]
    # 기존 승인 음성(synth.py)과 같은 설정: speed 1.0, sdp_ratio 0.2, noise_scale 0.6, noise_scale_w 0.8
    audio = m.tts_to_file(text, spk, None, speed=1.0, sdp_ratio=0.2, noise_scale=0.6, noise_scale_w=0.8, quiet=True)
    sr = m.hps.data.sampling_rate
    sf.write(path, audio, sr)
    return sr, len(audio) / sr

def qwen_loader(repo):
    def load():
        import torch
        from qwen_tts import Qwen3TTSModel
        torch.manual_seed(SEED)
        return Qwen3TTSModel.from_pretrained(repo, device_map="cpu", dtype=torch.float32)
    return load

def qwen_synth(m, text, path):
    import soundfile as sf, torch
    torch.manual_seed(SEED)
    wavs, sr = m.generate_custom_voice(text=text, language="Korean", speaker="Sohee")
    w = wavs[0]
    sf.write(path, w, sr)
    return sr, len(w) / sr

def chatter_load():
    import torch
    torch.manual_seed(SEED)
    # CPU 전용 환경: 체크포인트가 CUDA 텐서로 저장돼 있어 map_location 보정이 필요하다.
    _orig = torch.load
    torch.load = lambda *a, **k: _orig(*a, **{**k, "map_location": torch.device("cpu")})
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    return ChatterboxMultilingualTTS.from_pretrained(device="cpu")

def chatter_synth(m, text, path):
    import soundfile as sf, torch
    torch.manual_seed(SEED)
    wav = m.generate(text, language_id="ko")
    a = wav.squeeze().cpu().numpy()
    sf.write(path, a, m.sr)
    return m.sr, len(a) / m.sr

def supertonic_load():
    from supertonic import TTS
    t = TTS(model="supertonic-3", auto_download=True)
    return t

def supertonic_synth(t, text, path):
    import soundfile as sf, numpy as np
    style = t.get_voice_style(voice_name=os.environ.get("ST_VOICE", "F1"))
    wav, dur = t.synthesize(text, voice_style=style, lang="ko", speed=1.0)
    a = np.asarray(wav).squeeze()
    sr = t.sample_rate
    sf.write(path, a, sr)
    return sr, len(a) / sr

MODELS = {
    "melo": dict(label="MeloTTS Korean KR (기준선)", load=melo_load, synth=melo_synth,
                 repo="myshell-ai/MeloTTS-Korean", pkgs=["melotts", "torch", "transformers"]),
    "qwen17": dict(label="Qwen3-TTS 1.7B CustomVoice Sohee", load=qwen_loader("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"), synth=qwen_synth,
                   repo="Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice", pkgs=["qwen-tts", "torch", "transformers"]),
    "qwen06": dict(label="Qwen3-TTS 0.6B CustomVoice Sohee", load=qwen_loader("Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"), synth=qwen_synth,
                   repo="Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice", pkgs=["qwen-tts", "torch", "transformers"]),
    "chatterbox": dict(label="Chatterbox Multilingual ko", load=chatter_load, synth=chatter_synth,
                       repo="ResembleAI/chatterbox", pkgs=["chatterbox-tts", "torch", "transformers"]),
    "supertonic": dict(label="Supertonic 3 ko", load=supertonic_load, synth=supertonic_synth,
                       repo="Supertone/supertonic-3", pkgs=["supertonic", "onnxruntime"]),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, choices=MODELS)
    ap.add_argument("--out", required=True)
    ap.add_argument("--texts", default=str(Path(__file__).parent / "texts"))
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    cfg = MODELS[a.model]
    out = Path(a.out) / "raw" / a.model
    out.mkdir(parents=True, exist_ok=True)
    texts = {p.stem: p.read_text(encoding="utf-8").strip() for p in sorted(Path(a.texts).glob("T*.txt"))}
    ids = [f"T0{i}" for i in range(1, 7)]
    only = [x for x in a.only.split(",") if x]
    rec = dict(model=a.model, label=cfg["label"], repo=cfg["repo"], python=platform.python_version(),
               packages=pkg_versions(cfg["pkgs"]), cpu_threads=os.cpu_count(), device="cpu", seed=SEED, items=[])
    t0 = time.time()
    try:
        ctx = cfg["load"]()
        rec["load_sec"] = round(time.time() - t0, 2)
        rec["rss_mb_after_load"] = round(rss_mb(), 1)
    except Exception as e:
        rec["load_error"] = dict(type=type(e).__name__, message=str(e)[:2000], traceback=traceback.format_exc()[-3000:])
        (out / "results.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
        print("LOAD FAIL", a.model, type(e).__name__, str(e)[:300]); return 1
    for i in ids:
        if only and i not in only:
            continue
        if i not in texts:
            rec["items"].append(dict(id=i, status="skipped", reason=f"texts/{i}.txt 없음(원고 미제공). 대체 대본을 쓰지 않음"))
            continue
        path = out / f"{i}.wav"
        t1 = time.time()
        try:
            sr, dur = cfg["synth"](ctx, texts[i], str(path))
            el = time.time() - t1
            rec["items"].append(dict(id=i, status="ok", file=f"raw/{a.model}/{i}.wav", chars=len(texts[i]), sample_rate=sr,
                                     audio_sec=round(dur, 2), synth_sec=round(el, 2), rtf=round(el / dur, 2) if dur else None,
                                     rss_mb_peak=round(rss_mb(), 1), sha256=sha256(path)))
        except Exception as e:
            rec["items"].append(dict(id=i, status="failed", error=dict(type=type(e).__name__, message=str(e)[:1500], traceback=traceback.format_exc()[-2500:])))
        print(a.model, i, rec["items"][-1].get("status"), rec["items"][-1].get("synth_sec"), flush=True)
    rec["total_sec"] = round(time.time() - t0, 2)
    (out / "results.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())

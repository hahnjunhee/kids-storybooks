# 무료 한국어 TTS 실증 테스트 결과 (2026-12-10)

상태: **합성 25/30 완료, 청취 평가 대기.** 품질 점수 없음, 표준 엔진 미확정. T06(크리스마스 동화 P07 원고)은 원고를 받지 못해 합성하지 않았다. 다른 대본이나 모델로 대체하지 않았다.

## 환경 (Phase 1)
- CPU 4코어, RAM 15GB, GPU 없음, 디스크 60GB 여유. Python 3.11/3.12(모델별 독립 가상환경 uv). 유료 API·유료 GPU 사용 없음. 모든 합성은 이 세션 CPU에서 실행.
- 기존 MeloTTS 환경(저장소의 `synth.py`)은 이 세션에 없어 새로 구성했다. 합성 설정은 기존과 동일(speed 1.0, sdp_ratio 0.2, noise_scale 0.6, noise_scale_w 0.8, KR 화자).
- 고정한 버전: `tools/tts-bench/results/requirements/*.txt`. 시드 1234.

## 실행 모델과 라이선스 검증
| 모델 | HF 리비전 | 패키지 | 가중치 라이선스 | 생성 음성 | 비고 |
|---|---|---|---|---|---|
| Supertonic 3 (보이스 F1, ko) | 3cadd1ee6394 | supertonic 1.3.1, onnxruntime 1.32.0 | OpenRAIL-M(LICENSE 직접 읽음) | 제6조: 라이선서는 Output 권리 주장 없음, 사용자가 책임 | 코드 MIT(HF 카드·저장소 LICENSE 확인). 사용 제한 Attachment A: (e) 기계 생성임을 명시해야 함 → "AI 음성" 표기 유지 필수. (l) 의료 조언·결과 해석 금지 → T04 같은 신체 설명 교육 콘텐츠는 의료 조언이 아니라는 해석이 필요(법률 자문 아님, 사용자 판단) |
| Qwen3-TTS 1.7B CustomVoice, Sohee | 0c0e3051f131 | qwen-tts 0.1.1, torch 2.15.0+cpu, transformers 4.57.3 | Apache-2.0(HF 메타데이터) | 별도 제한 확인 못함 | 한국어·Sohee는 공식 README에서 직접 확인 |
| Qwen3-TTS 0.6B CustomVoice, Sohee | 85e237c12c02 | 동일 | Apache-2.0(HF) | 동일 | |
| Chatterbox Multilingual ko | 5bb1f6ee58e5 | chatterbox-tts 0.1.7, torch 2.6.0, transformers 5.2.0 | MIT(HF 메타데이터) | 출력에 Perth 워터마크가 자동 삽입됨(`mtl_tts.py`) | 상업 서비스 종료·아카이브 상태는 2차 자료(Resemble 페이지)이며, GitHub 접근 제한으로 저장소의 아카이브 표시는 직접 확인하지 못함 |
| MeloTTS Korean (기준선) | 0207e5adfc90 | melotts 0.1.2(커밋 209145371cff), torch 2.15.0+cpu | MIT(HF) | 기존 승인 음성과 동일 설정 | 학습 데이터 출처 위험은 기획안 §9에서 사용자가 수용 |

미검증: 모델 카드 밖의 학습 데이터 출처, Chatterbox 저장소 아카이브 여부, 생성 음성 재배포에 대한 법적 해석(위는 문서 문구일 뿐 법률 자문이 아님).

## 실행 결과 (T01~T05, CPU, 워밍업 별도 없음)
| 모델 | 로드(초) | 최대 상주 메모리(MB) | T01~T05 합성 시간(초) | 샘플레이트 |
|---|---|---|---|---|
| Supertonic 3 | 5.1 | 625 | 1.3 / 1.1 / 1.2 / 0.8 / 1.0 | 44100 |
| MeloTTS | 15.5 | 2,369 | 10.7* / 2.3 / 2.2 / 1.3 / 2.1 | 44100 |
| Qwen3 0.6B | 25.1 | 5,803 | 29.1 / 31.1 / 19.5 / 16.8 / 25.1 | 24000 |
| Qwen3 1.7B | 20.2 | 11,519 | 29.7 / 33.1 / 25.1 / 15.3 / 20.4 | 24000 |
| Chatterbox | 41.2 | 7,264 | 30.0 / 17.7 / 19.7 / 15.7 / 20.3 | 24000 |

*첫 호출 초기화 포함. 음성 길이·파일 해시는 `results/raw/*/results.json`. Qwen 1.7B는 15GB RAM의 약 77%를 쓴다.

## 설치·합성 중 문제와 원인
- MeloTTS 1차 로드 실패: `MeCab` 사전 없음(unidic 패키지가 사전 없이 설치됨). `unidic` 제거 후 `unidic-lite` 사용, NLTK 데이터를 curl로 수동 설치, `setuptools<81`·`python-mecab-ko` 설치로 해결(기존 `video-test/TTS_RESEARCH.md` 절차와 일치). NLTK 내장 다운로더의 "Security Violation" 로그는 프록시 때문이며 무해.
- Chatterbox: CUDA 체크포인트 로드를 위해 `torch.load(map_location=cpu)` 보정 필요(러너에 반영).
- Gemini TTS: 이 세션 키가 `API_KEY_SERVICE_BLOCKED`라 이번 테스트에서 제외(요청 목록에도 없음).
- 보조 자동 점검(받아쓰기)을 한 번 돌렸을 때 PyAV 버전 불일치로 실패해 ffmpeg 디코딩으로 우회.

## 보조 자동 점검 (청취 대체 아님)
Whisper small(CPU) 받아쓰기와 대본의 글자 유사도(`results/asr_check.json`). 음성 길이 차이(Chatterbox가 짧음)에도 누락 문장은 발견되지 않았다. 다만 모든 모델이 T04 "이관"을 "이과"로 받아쓴 점은 ASR 한계일 수 있어 판단하지 않는다. T05 "섭씨 0도" 등 숫자 읽기는 **청취로 확인해야 한다**. 이 수치는 품질 점수가 아니다.

## 블라인드 평가 도구 (Phase 4)
`results/blind_eval.html` (단일 파일, 오디오 내장 약 2.4MB, 서버 불필요, 폰에서 열 수 있음).
- 모델명 숨김(Voice 1~5 별칭), 대본별 재생 순서 무작위, 항목별 점수(자연 30·발음 25·감정 20·호흡 15) + 누락·추가·중대오류 수 + 메모, Voice별 화자 일관성 10.
- 입력은 브라우저에 자동 저장, JSON/CSV 내보내기, 모든 입력 후에만 모델명 공개.
- 청취용 MP3는 원본 WAV를 변경하지 않고 별도로 만들었다: loudnorm I=-18 LUFS, TP=-2, mono, 96kbps(`results/listening.json`에 해시).
- Playwright(Chromium)로 검증: 대본별 5개 오디오 로드, 재생 및 재생 위치 진행, 미입력 시 공개 차단, 입력 후 공개, 페이지 오류 없음. 실제 폰(안드로이드) 재생은 미검증.
- 한계: 정답표가 HTML 소스에 base64로 들어 있어 소스를 열면 볼 수 있다. 자기 점검용 블라인드다.

## 남은 일
1. 사용자 요청: **T06(크리스마스 동화 P07 원고) 텍스트 제공** → `tools/tts-bench/texts/T06.txt`로 합성 후 평가 도구 재생성.
2. GPT TTS Benchmark v0.1 코드·대본은 이 저장소와 접근 가능한 저장소에서 찾지 못해 검토하지 못했다. 전달받으면 비교 보완.
3. 사용자 청취 평가 → 결과 JSON을 받아 표준 엔진 후보 선정. 평가 전에는 확정하지 않는다.
4. 긴 원고(T06)에서 Qwen 1.7B 메모리·시간 부담 확인. 일관성(장면 간 화자)은 T06 완료 후 의미 있음.
5. 선정 후 `synth.py` Provider 분리, 공통 플레이어 회귀 검증, 가이드라인 반영은 별도 PR.

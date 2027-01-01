#!/usr/bin/env bash
# 저장소 루트에서 실행: bash tools/podcast-tests/run-tests.sh [시험 이름 일부]
set -euo pipefail
PORT="${PORT:-8765}"
node tools/narration/tests/serve.js "$PWD" "$PORT" & SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; sleep 1
BASE="http://127.0.0.1:$PORT/kids-storybooks" NODE_PATH="${NODE_PATH:-$(npm root -g)}" node tools/podcast-tests/podcast-test.js "$@"

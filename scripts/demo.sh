#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

PORT="${PORT:-3939}"
MOCK_PORT="${MOCK_PORT:-4010}"
WORK="$(mktemp -d)"
CLI="node apps/cli/dist/cli.js"

export FONOTEKA_DATA_DIR="$WORK/data"
export FONOTEKA_TRANSCRIBER_URL="http://127.0.0.1:$MOCK_PORT/v1"
export FONOTEKA_CLASSIFIER_URL="http://127.0.0.1:$MOCK_PORT/v1"
export MOCK_PORT

cleanup() { kill "${MOCK_PID:-}" "${SERVER_PID:-}" 2>/dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT

[ -f apps/cli/dist/cli.js ] || pnpm turbo run build --filter=@fonoteka/cli

node scripts/mock-providers.mjs & MOCK_PID=$!

node -e '
const header = Buffer.alloc(44);
const samples = 16000;
header.write("RIFF", 0); header.writeUInt32LE(36 + samples * 2, 4); header.write("WAVEfmt ", 8);
header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
header.writeUInt32LE(16000, 24); header.writeUInt32LE(32000, 28); header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(samples * 2, 40);
require("fs").writeFileSync(process.argv[1], Buffer.concat([header, Buffer.alloc(samples * 2)]));
' "$WORK/memo.wav"

echo "== mint a device token (what you would flash onto the ESP32)"
TOKEN="$($CLI issueDeviceToken --name "demo dictaphone" --yes | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).token')"
echo "$TOKEN"

$CLI serve --port "$PORT" & SERVER_PID=$!
until curl -fs "http://127.0.0.1:$PORT/openapi.json" >/dev/null; do sleep 0.2; done

echo
echo "== without a token the server refuses"
curl -s -o /dev/null -w "HTTP %{http_code}\n" "http://127.0.0.1:$PORT/search?query=x&limit=5"

KEY="$(node -p 'require("crypto").randomUUID()')"
URL="http://127.0.0.1:$PORT/notes?idempotencyKey=$KEY&contentType=audio%2Fwav&recordedAt=$(date +%s)000"

echo
echo "== the device uploads raw WAV bytes"
curl -s -X POST "$URL" -H "Authorization: Bearer $TOKEN" -H "Content-Type: audio/wav" --data-binary "@$WORK/memo.wav" | node -p 'JSON.stringify(JSON.parse(require("fs").readFileSync(0, "utf8")), null, 2)'

echo
echo "== a retry with the same key is a no-op"
curl -s -X POST "$URL" -H "Authorization: Bearer $TOKEN" -H "Content-Type: audio/wav" --data-binary "@$WORK/memo.wav" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).duplicate'

sleep 1

echo
echo "== search for what was said (stemmed, prefix)"
curl -s "http://127.0.0.1:$PORT/search?query=tomato%20fen&limit=5" -H "Authorization: Bearer $TOKEN" | node -p 'JSON.stringify(JSON.parse(require("fs").readFileSync(0, "utf8")), null, 2)'

echo
echo "== the CLI reads the same vault"
$CLI listNotes --limit 5 | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).notes.map((n) => n.state + "  " + n.title).join("\n")'

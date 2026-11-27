#!/usr/bin/env bash
set -euo pipefail

port=${SMOKE_PORT:-38173}
log=$(mktemp)
NODE_ENV=production PORT="$port" node server.ts > "$log" 2>&1 &
server_pid=$!

cleanup() {
  kill -TERM "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
  rm -f "$log"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for ((attempt = 0; attempt < 20; attempt++)); do
  kill -0 "$server_pid" 2>/dev/null || break
  # Wait for this process to start listening before sending the probe.
  if grep -Fq ":$port (production)" "$log" &&
    status=$(curl --silent --max-time 2 --output /dev/null --write-out '%{http_code}' \
      "http://127.0.0.1:$port/api/health") && [[ "$status" == 200 ]]; then
    echo 'Production /api/health returned HTTP 200'
    exit 0
  fi
  sleep 1
done

cat "$log" >&2
echo 'Production /api/health did not return HTTP 200' >&2
exit 1

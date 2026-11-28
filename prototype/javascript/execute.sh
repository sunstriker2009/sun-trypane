#!/bin/sh
set -eu

head -c "$1" > main.cjs
cat > stdin.txt
if ! node --check main.cjs >&2; then
  exit 65
fi
exec node --max-old-space-size=128 main.cjs < stdin.txt

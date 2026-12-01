#!/bin/sh
set -eu
head -c "$1" > main.py
cat > stdin.txt
# Compile the whole file before any user statement runs. No bytecode persistence.
if ! python3 -I -B -c 'import pathlib; compile(pathlib.Path("main.py").read_bytes(), "/work/main.py", "exec")' >&2; then
  exit 65
fi
exec python3 -I -B -u /work/main.py < stdin.txt

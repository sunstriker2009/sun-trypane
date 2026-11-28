"""Bundle real js/wasm compiler export data; no hand-written API stubs."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parent
target = root / "exports"
shutil.rmtree(target, ignore_errors=True)
target.mkdir()
env = dict(os.environ, GOOS="js", GOARCH="wasm", CGO_ENABLED="0",
           GOENV="off", GOTOOLCHAIN="local", GO111MODULE="off", GOPROXY="off", GOSUMDB="off")
listing = subprocess.check_output([
    "go", "list", "-export", "-deps", "-trimpath", "-f",
    "{{if .Export}}{{.ImportPath}} {{.Export}}{{end}}", "fmt", "strings", "math", "strconv"
], env=env, text=True)
manifest = {}
for line in listing.splitlines():
    if not line:
        continue
    package, archive = line.split(" ", 1)
    data = Path(archive).read_bytes()
    assert data[:8] == b"!<arch>\n", archive
    offset = 8
    while offset < len(data):
        header = data[offset:offset + 60]
        assert len(header) == 60 and header[58:] == b"`\n", archive
        size = int(header[48:58])
        member = header[:16].decode().strip().rstrip("/")
        payload = data[offset + 60:offset + 60 + size]
        if member == "__.PKGDEF":
            name = hashlib.sha256(package.encode()).hexdigest() + ".export"
            (target / name).write_bytes(b"!<arch>\n" + header + payload + (b"\n" if size % 2 else b""))
            manifest[package] = name
            break
        offset += 60 + size + size % 2
    else:
        raise RuntimeError(f"No compiler export data for {package}")
(target / "manifest.json").write_text(json.dumps(manifest, sort_keys=True) + "\n")
print(json.dumps({"packages": len(manifest), "exportBytes": sum(p.stat().st_size for p in target.iterdir())}))

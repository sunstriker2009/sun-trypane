#!/usr/bin/env bash
set -euo pipefail

fail() { printf 'TryPane desktop check: %s\n' "$*" >&2; exit 1; }

[[ $# -eq 0 ]] || fail 'Run this script without arguments.'
profile_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo_root=$(cd -- "$profile_dir/../../.." && pwd)
cd -- "$repo_root"

for command in git node npm curl docker; do
  command -v "$command" >/dev/null 2>&1 || fail "Install $command and add it to PATH."
done
node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)' ||
  fail 'Use Node.js 24 or later.'
if ! command -v sha256sum >/dev/null 2>&1 && ! command -v shasum >/dev/null 2>&1; then
  fail 'Install sha256sum or shasum.'
fi
if ! docker_os=$(docker info --format '{{.OSType}}'); then
  fail 'Start Docker and make sure your local Docker context is accessible.'
fi
[[ "$docker_os" == linux ]] || fail 'Switch Docker to Linux containers.'

printf '\nInstalling TryPane build tools from the lockfile...\n'
npm ci --ignore-scripts --no-audit --no-fund
printf '\nBuilding both local C# profiles (no host .NET SDK needed)...\n'
docker build -t trypane-csharp-prototype:local-v2 prototype/csharp
bash "$profile_dir/build.sh"
printf '\nChecking both profiles with the installed TryPane package...\n'
node tools/csharp-codefolio-audit.mjs
printf 'Report: %s/dist/audit/codefolio-csharp-local.json\n' "$repo_root"

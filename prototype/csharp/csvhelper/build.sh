#!/usr/bin/env bash
set -euo pipefail

profile_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo_root=$(cd -- "$profile_dir/../../.." && pwd)
context=$(mktemp -d)
trap 'rm -rf -- "$context"' EXIT
cp "$profile_dir/"{Dockerfile,Snippet.csproj,packages.lock.json,NuGet.Config,execute.sh,NOTICE.md} "$context/"
cp "$repo_root/LICENSE" "$context/"
package=csvhelper.33.1.0.nupkg
curl --fail --location --retry 3 --silent --show-error --output "$context/$package" \
  "https://api.nuget.org/v3-flatcontainer/csvhelper/33.1.0/$package"
(cd "$context" && printf '%s  %s\n' a447d7e28eb7c6ea48eeebb07baa9ad393a77b4a49ed46f3cc9a8b8784a18eef "$package" | sha256sum -c -)
docker build --network=none -t trypane-csharp-prototype:csvhelper-33.1.0 "$context"

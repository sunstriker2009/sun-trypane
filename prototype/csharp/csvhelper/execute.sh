#!/bin/sh
set -eu

cp /opt/trypane/Snippet.csproj /opt/trypane/NuGet.Config /opt/trypane/packages.lock.json .
head -c "$1" > source.in
cat > stdin.txt

# Accept only the exact optional CodeFolio package marker, on the first line.
# It is not a restore instruction; the fixed project already pins the package.
first=$(head -n 1 source.in)
cr=$(printf '\r')
case "$first" in
  '#:package CsvHelper@33.1.0'|'#:package CsvHelper@33.1.0'"$cr")
    printf '\n' > Program.cs
    tail -n +2 source.in >> Program.cs
    ;;
  '#:'*)
    printf '%s\n' 'Unsupported file directive. This profile only accepts a leading #:package CsvHelper@33.1.0 marker.' >&2
    exit 65
    ;;
  *)
    mv source.in Program.cs
    ;;
esac
rm -f source.in

if ! dotnet restore --configfile NuGet.Config --locked-mode --disable-build-servers > restore.log 2>&1; then
  cat restore.log >&2
  exit 65
fi
if ! dotnet build --no-restore --disable-build-servers --nologo -o out > build.log 2>&1; then
  cat build.log >&2
  exit 65
fi
grep 'warning ' build.log >&2 || true
exec dotnet out/Snippet.dll < stdin.txt

#!/bin/sh
# A shared BLOOD_DB silently redirects a second package to the first
# workspace in Blood 0.0.25. Check every compiler input in isolation.
set -eu
cd "$(dirname "$0")/.."
root=$(pwd -P)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/reshoot-verify.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP TERM INT
mkdir -p "$tmp/project/studio" "$tmp/project/tools"
for group in src lab optics; do
    mkdir "$tmp/project/$group"
    cp "$group"/*.blood "$tmp/project/$group/"
done
for script in build.sh build-lab.sh build-optics.sh; do
    cp "tools/$script" "$tmp/project/tools/"
    export BLOOD_DB="$tmp/$script-db"
    export XDG_CACHE_HOME="$tmp/$script-cache"
    printf 'Testing %s\n' "$script"
    sh "$tmp/project/tools/$script"
done
for module in engine lab reader; do
    cmp "$tmp/project/studio/$module.wasm" "$root/studio/$module.wasm"
    printf '%s.wasm matches the published module\n' "$module"
done

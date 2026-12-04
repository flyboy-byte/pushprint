#!/bin/sh
set -eu

version=${1:?Usage: npm run package:server -- v1.0.0}
case "$version" in
  v[0-9]*) ;;
  *) printf '%s\n' 'Use a release tag such as v1.0.0.' >&2; exit 1 ;;
esac
case "$version" in
  *[!a-zA-Z0-9.-]*) printf '%s\n' 'Invalid release tag.' >&2; exit 1 ;;
esac

git_root=$(git rev-parse --show-toplevel)
cd "$git_root"
revision=$(git rev-parse --verify "refs/tags/$version^{commit}")
package_version=$(git show "$revision:package.json" | node -p 'JSON.parse(require("node:fs").readFileSync(0)).version')
if [ "v$package_version" != "$version" ]; then
  printf '%s\n' 'The release tag must match package.json.' >&2
  exit 1
fi

name="pushprint-server-$version"
mkdir -p release
git archive --format=tar.gz --prefix="$name/" --output="release/$name.tar.gz" "$revision" \
  server.js package.json lib public licenses scripts test docs README.md AGENTS.md CONTRIBUTING.md SECURITY.md
(
  cd release
  sha256sum "$name.tar.gz" > "$name.tar.gz.sha256"
)
printf 'Created release/%s.tar.gz and its SHA-256 checksum.\n' "$name"

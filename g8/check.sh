set -eu
sha256sum --quiet -c g8/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g8.1.tgz -C "$tmp/node_modules/dsh-soul-bridge" --strip-components=1
cp g8/{test.mjs,jobs.json,sources.json} "$tmp/"
(cd "$tmp"; HOME="$tmp" TMPDIR="$tmp" DSH_HOME="$tmp" node test.mjs >out)
cat "$tmp/out"
node g8/grade.mjs <"$tmp/out"

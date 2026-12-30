set -euo pipefail
sha256sum --quiet -c g10/LOCK
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g10.1.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g10/test.mjs "$t/"
cd "$t";export HOME="$t" DSH_HOME="$t" TMPDIR="$t"
node test.mjs setup
node test.mjs crash && exit 1 || test "$?" = 74
node test.mjs prepare
node test.mjs worker & p=$!
node test.mjs worker & r=$!
wait "$p";wait "$r"
node test.mjs check

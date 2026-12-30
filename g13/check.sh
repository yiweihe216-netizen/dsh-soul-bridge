set -eu
sha256sum --quiet -c g13/LOCK
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar xzf *.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g13/{*.json,score.py,test.mjs} "$t/"
cd "$t";export HOME="$t" DSH_HOME="$t"
python3 score.py validation
mkdir negative;cp *.json test.mjs negative/; (cd negative;node test.mjs negative)
node test.mjs >out
cat out
python3 score.py <out

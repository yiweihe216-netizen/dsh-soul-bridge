set -eu
t=$(mktemp -d);trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar xzf *.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g13/{*.json,score.py} g14/test.mjs "$t/"
cd "$t";export HOME="$t" DSH_HOME="$t"
python3 score.py validation
for mode in train withdraw restart;do node test.mjs "$mode";done
for mode in generation security score;do mkdir "$mode";cp *.json test.mjs "$mode/";done
(cd generation;node test.mjs generation)
(cd security;node test.mjs security)
(cd score;node test.mjs score)>out
cat out;python3 score.py <out

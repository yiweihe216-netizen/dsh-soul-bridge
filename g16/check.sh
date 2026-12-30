set -euo pipefail
sha256sum --quiet -c g16/LOCK
t=$(mktemp -d);trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar xzf *.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g16/{test.mjs,score.py,post.json,policy.json} "$t/"
mode=control
if [ "$#" = 1 ];then mode=model;cp "$1" "$t/answers.json";else cp g16/policy.json "$t/answers.json";fi
cd "$t";export HOME="$t" DSH_HOME="$t"
mkdir negative;cp test.mjs *.json negative/; (cd negative;node test.mjs negative)
node test.mjs >out;cat out;python3 score.py "$mode"

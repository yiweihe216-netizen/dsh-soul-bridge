set -euo pipefail
sha256sum --quiet -c g15/LOCK
if [ "$#" = 1 ];then (cd g15;python3 verify.py model)<"$1";exit;fi
t=$(mktemp -d);trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar xzf *.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g13/{*.json,score.py} g15/{*.mjs,data.json,verify.py} "$t/"
(cd "$t";export HOME="$t" DSH_HOME="$t";python3 score.py validation;python3 verify.py train;node run.mjs;python3 verify.py check)
if [ "${SAVE15:-}" = yes ];then mkdir g15/results;cp -r "$t"/{out,runs.json,observed.json} g15/results/;fi

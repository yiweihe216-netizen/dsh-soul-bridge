set -eu
sha256sum --quiet -c g6/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g6.1.tgz -C "$tmp/node_modules/dsh-soul-bridge" --strip-components=1
cp g6/{events.mjs,issuer.mjs,cases.json,gold.json,blind.json,replay.mjs,policy.json} "$tmp/"
if [ "$#" = 0 ];then
 (cd "$tmp"; export HOME="$tmp" DSH_HOME="$tmp";node events.mjs;node replay.mjs smoke </dev/null)
else
 (cd "$tmp";HOME="$tmp" DSH_HOME="$tmp" node replay.mjs) <"$1" >"$tmp/out"
 cat "$tmp/out"
 node g6/grade.mjs <"$tmp/out"
fi

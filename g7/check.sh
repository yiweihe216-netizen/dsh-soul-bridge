set -eu
sha256sum --quiet -c g7/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g7.1.tgz -C "$tmp/node_modules/dsh-soul-bridge" --strip-components=1
cp g7/{test.mjs,blind.json,replay.mjs,policy.json} "$tmp/"
if [ "$#" = 0 ];then
 (cd "$tmp"; export HOME="$tmp" DSH_HOME="$tmp";node test.mjs >out)
 cat "$tmp/out";node g7/verify.mjs <"$tmp/out"
else
 (cd "$tmp";HOME="$tmp" DSH_HOME="$tmp" node replay.mjs) <"$1" >"$tmp/out"
 cat "$tmp/out"
 node g7/grade.mjs <"$tmp/out"
fi

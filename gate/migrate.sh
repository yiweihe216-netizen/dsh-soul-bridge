set -eu
tmp=$(mktemp -d)
mkdir -p "$tmp/packet/qq45/package/src"
tar -xzf *qq.46.tgz -C "$tmp"
cp package/src/util.js "$tmp/packet/qq45/package/src/"
cp package/package.json "$tmp/packet/qq45/package/"
patch -s -o "$tmp/packet/qq45/package/src/bridge.js" package/src/bridge.js <gate/qq45.diff
base=$PWD
(cd "$tmp/packet/qq45"; sha256sum --quiet -c "$base/gate/qq45.sha256")
sed 's@packet/qq44@packet/qq45@g;s/QQ44 file/QQ45 file/' packet.test.mjs >"$tmp/upgrade45.test.mjs"
(cd "$tmp"; node --test upgrade45.test.mjs)

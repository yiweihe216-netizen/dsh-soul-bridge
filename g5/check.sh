set -eu
sha256sum --quiet -c g5/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g5.1.tgz -C "$tmp/node_modules/dsh-soul-bridge" --strip-components=1
cp g5/{run.mjs,issuer.mjs,cases.json,gold.json} "$tmp/"
(cd "$tmp"; HOME="$tmp" DSH_HOME="$tmp" node run.mjs)

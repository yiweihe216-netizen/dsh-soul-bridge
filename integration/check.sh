set -eu
sha256sum --quiet -c integration/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g4.1.tgz -C "$tmp/node_modules/dsh-soul-bridge" --strip-components=1
cp integration/{run.mjs,judge.mjs,inputs.json,answers.json} "$tmp/"
(cd "$tmp"; HOME="$tmp" DSH_HOME="$tmp" node run.mjs)

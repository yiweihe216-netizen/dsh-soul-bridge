set -euo pipefail
sha256sum --quiet -c g11/LOCK g11/CANDIDATE
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar xzf g11/candidate/*.tgz -C "$t"
cp -r "$t/package/." "$t/node_modules/dsh-soul-bridge/"
cp g11/test.mjs verify-core.mjs g11/candidate/*.tgz "$t/"
tar xzf *g10.1.tgz -C "$t" --transform='s@^package/@base/@'
python3 -I - "$t" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
def allfiles(name):
 d=root/name
 return {str(x.relative_to(d)):x.read_bytes() for x in d.rglob('*') if x.is_file()}
a,b=allfiles('base'),allfiles('package')
assert a.keys()==b.keys()
assert {p for p in a if a[p]!=b[p]}=={'package.json','src/tree.js'}
assert b['package.json']==a['package.json'].replace(b'qq.46.g10.1',b'qq.46.g11.1')
start=b'    for (let i = pre;'
end=b'    hunks.push('
x=a['src/tree.js'];y=b['src/tree.js']
assert y.startswith(x[:x.index(start,x.index(b'export function diffTrees('))])
assert y.endswith(x[x.index(end,x.index(b'export function diffTrees(')):])
PY
cd "$t";export HOME="$t" TMPDIR="$t" DSH_HOME="$t"
timeout 10 node test.mjs | python3 -I -c 'import json,sys; v=json.load(sys.stdin); assert len(v)>=20 and all(x is True for x in v.values());print("candidate assertions",len(v))'
node verify-core.mjs

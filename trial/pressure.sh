set -eu
out=$(mktemp -d)
python3 trial/repro.py >"$out/repro.jsonl"
python3 trial/pressure.py >"$out/pressure.jsonl"
python3 - "$out" <<'PY'
import sys,json,collections
for name in ['repro','pressure']:
 for x in map(json.loads,open(sys.argv[1]+'/'+name+'.jsonl')):
  assert len(x['probes'])==(4 if name=='pressure' or x['mode'].startswith('pause') else 12)
  assert all(y['integrity']=='ok' and y['rows']==2 for y in x['probes'])
  print(x['mode'],x['run'],collections.Counter(y['reason'] for y in x['probes']))
PY
echo "Temporary results $out"

import json,sys
from pathlib import Path
gold=json.loads(Path(__file__).with_name('gold.json').read_text())
files=Path(sys.argv[1])
assert {p.stem for p in files.glob('*.json')}==set(gold)
for name,value in gold.items():
 raw=json.loads((files/(name+'.json')).read_text())
 if json.dumps(raw,sort_keys=True)!=json.dumps(value,sort_keys=True):raise SystemExit('REJECT '+name)
 print('PASS',name)

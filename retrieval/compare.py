"""Compare paired ranks and optional fresh replay. Timing excluded."""
from pathlib import Path
import json,sys,hashlib
here=Path(__file__).resolve().parent
def read(p):
 rows=[json.loads(x) for x in p.read_text().splitlines()]
 assert len(rows)==len({r['id'] for r in rows})
 return rows
def stable(r):
 return {k:v for k,v in r.items() if k not in ['writeMs','findMs','dateMs','keyMs','bytes']}
allids=set()
for split in ['dev','holdout']:
 old=read(here/f'37-{split}.jsonl')
 current=read(here/f'38-{split}.jsonl')
 assert len(old)==len(current)==dict(dev=93,holdout=407)[split]
 for a,b in zip(old,current):
  assert b['id'] not in allids
  allids.add(b['id'])
  for k in ['id','type','split','gold','newest','sessionCount','duplicates','future','futureGold','skipped','added']:
   assert a[k]==b[k],(b['id'],k)
  for k in ['keyword','recent']:assert a['scores'][k]==b['scores'][k],(b['id'],k)
  assert not b['scores']['strict']['future']
  if not b['future']:assert b['scores']['strict']==b['scores']['plugin']
 if len(sys.argv)>1:
  replay=read(Path(sys.argv[1])/f'{split}-replay.jsonl')
  assert list(map(stable,current))==list(map(stable,replay))
  oldpath=Path(sys.argv[1])/f'old-{split}.jsonl'
  if oldpath.exists():
   assert list(map(stable,old))==list(map(stable,read(oldpath)))
   print(split,'PASS QQ37 replay',len(old))
  print(split,'PASS independent extracted core replay',len(replay))
 print(split,'PASS common baselines, eligible counts and cutoff',len(current))
 answered=[r for r in current if r['type']!='abstention']
 for name,rs in [('all',answered),('no-future',[r for r in answered if not r['future']]),('no-future-gold',[r for r in answered if not r['futureGold']])]:
  for method in ['recent','keyword','plugin','strict']:
   data=[r['scores'][method] for r in rs]
   print(split,name,method,len(data),'hit@5',sum(x['h5'] for x in data),'off-gold@1',sum(not x['empty'] and not x['h1'] for x in data),'nonempty',sum(not x['empty'] for x in data))
 print('gain vs keyword',sum(r['scores']['plugin']['h5'] and not r['scores']['keyword']['h5'] for r in answered),'loss',sum(r['scores']['keyword']['h5'] and not r['scores']['plugin']['h5'] for r in answered))
 assert sum(r['scores']['plugin']['h5'] for r in answered)>sum(r['scores']['plugin'].get('h5',False) for r in old)
assert len(allids)==500

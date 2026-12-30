import json,collections
def load(p):return list(map(json.loads,open(p)))
def results(prefix):
 key={x['blind']:x['arm'] for x in load(prefix+'.key.jsonl')}
 return {x['id']:x for x in load(prefix+'.scores') if key[x['blind']]=='retrieved'}
a,b=results('answers/holdout'),results('chain/legacy')
for kind in sorted({x['kind'] for x in a.values()}):
 ids=[i for i,x in a.items() if x['kind']==kind]
 print(kind,len(ids),*[sum(d[i][k] for i in ids) for d in [a,b] for k in ['correct','attempt','stale']])

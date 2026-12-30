import json,collections
def lines(f):return list(map(json.loads,open('answers/'+f)))
key={x['blind']:x for x in lines('holdout.key.jsonl')}
gold={x['id']:x for h in lines('frozen.jsonl') if h['split']=='holdout' for x in h['tasks']}
counts=collections.Counter()
for r in lines('holdout.scores'):
 k=key[r['blind']]
 if k['arm']!='retrieved':continue
 x=gold[r['id']]
 full=set(x['gold'])<=set(k['ids'])
 reason='success' if r['correct'] else 'stale' if r['stale'] else 'miss' if not r['attempt'] else 'false'
 counts[(x['kind'],full,reason)]+=1
for k,v in sorted(counts.items()):print(*k,v)

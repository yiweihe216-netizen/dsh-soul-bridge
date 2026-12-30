import json,collections
def data(p):return list(map(json.loads,open(p)))
a=data('answers/holdout.scores')
k={x['blind']:x for x in data('answers/holdout.key.jsonl')}
b={x['id']:x for x in data('chain/legacy.scores') if k[x['blind']]['arm']=='retrieved'}
q={x['id']:x for h in data('answers/frozen.jsonl') for x in h['tasks']}
count=collections.Counter()
for r in a:
 z=k[r['blind']]
 if z['arm']!='retrieved':continue
 if r['stale']:group='latest present' if set(q[r['id']]['gold'])<=set(z['ids']) else 'latest absent'
 elif r['kind']=='alias':group='alias'
 else:group='remaining'
 y=b[r['id']]
 count[group,'total']+=1
 count[group,'correct']+=int(y['correct'])
 count[group,'stale']+=int(y['stale'])
 count[group,'abstain']+=int(not y['attempt'])
 count[group,'wrong attempts']+=int(y['attempt'] and not y['correct'])
for key in sorted(count):print(*key,count[key])

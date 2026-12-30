import sys
base=sys.argv[1] if len(sys.argv)>1 else "packet"
import json,collections,re
def read(f):return list(map(json.loads,open(f)))
a=read('answers/frozen.jsonl')
ds={d['sid']:d for h in a for d in h['docs']}
qs={x['id']:x for h in a for x in h['tasks']}
k={x['blind']:x for x in read(base+'/answers.key.jsonl') if x['arm']=='packet'}
counts=collections.Counter()
for x in read(base+'/answers.scores'):
 if x['blind'] not in k or x['correct']:continue
 r=k[x['blind']];q=qs[x['id']]
 top=r['manual'][0]
 latest=max(ds[s]['t'] for s in q['gold'])
 text=re.sub('PX-\\d+','ID',ds[top[0]]['text'])
 counts[x['kind'],r['reason'],len(q['gold']),('later' if top[2]>latest else 'same' if top[2]==latest else 'earlier'),text]+=1
for key,n in sorted(counts.items()):print(*key,n)
assert sum(counts.values())==241

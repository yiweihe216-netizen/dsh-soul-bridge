# Blind exact grading. Does not read arm mapping, timings or retrieved input.
import json,sys
gold={x['id']:(h['fid'],x) for h in map(json.loads,open(sys.argv[3]+'/frozen.jsonl')) if h['split']==sys.argv[1] for x in h['tasks']}
seen=set()
for r in map(json.loads,open(sys.argv[2]+'.blind.jsonl')):
 fid,x=gold[r['id']]
 assert r['blind'] not in seen
 seen.add(r['blind'])
 pos=x['answer']!=None
 attempt=r['value']!=None
 correct=not r['cut'] and x['answer']==r['value']
 cites=pos and attempt and set(r['cites'])==set(x['gold'])
 print(json.dumps(dict(blind=r['blind'],id=r['id'],fid=fid,kind=x['kind'],pos=pos,attempt=attempt,correct=correct,cites=cites,strict=correct and cites,stale=attempt and x['stale']==r['value'],cut=r['cut'])))
assert len(seen)==5*len(gold)

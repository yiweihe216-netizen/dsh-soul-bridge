import sys,json,pathlib
d=pathlib.Path(sys.argv[1])
def clean(rows):
 return [{k:v for k,v in x.items() if k not in ('ms','findMs','writeMs')} for x in rows]
a=clean(map(json.loads,open('evidence/39.jsonl')))
b=clean(map(json.loads,open(d/'strict-re.jsonl')))
assert a==b and len(a)==407
print('PASS strict ranks, decisions, labels, writes, sizes',len(a))
x,y=[json.load(open(p)) for p in ('evidence/zh39.json',d/'zh-re.json')]
for z in (x,y):
 del z['writeMs']
 z['results']=clean(z['results'])
assert x==y and len(x['results'])==1190
print('PASS Chinese ranks, restart, storage',len(x['results']))

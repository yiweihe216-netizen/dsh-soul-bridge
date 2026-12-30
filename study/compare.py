import math,json
def read(p):return json.load(open('study/'+p+'.json'))['results']
def rows(p):return list(map(json.loads,open(p)))
ex=json.load(open('evidence/exclusions.json'))
z=read('timed')
assert len(z)==1190
for a,b in zip(z,read('new')):
 assert a['id']==b['id'] and a['ranks']['plugin']==b['ranks']['plugin']
Z=[x for x in z if not any(ex[x['id']])]
for k in ['ms','bigramMs']:
 print('p95',k,sorted(x[k] if k=='ms' else x['ranks'][k] for x in Z)[math.ceil(.95*len(Z))-1])
for mixed in [True,False]:
 t=[x for x in Z if x['mixed']==mixed]
 print('mixed',mixed,len(t),*[sum(x['i'] in x['ranks']['plugin'][:i] for x in t) for i in [1,5]])
for name,orig in [('cal','calibration'),('val','validation')]:
 a=rows('study/'+name+'.jsonl')
 b=rows('evidence/'+orig+'.jsonl')
 assert len(a)==len(b) and all(x['id']==y['id'] and x['truth']==y['truth'] for x,y in zip(a,b))
 for v in [b,[dict(x,**{'pass':x['score']>=50}) for x in a]]:
  print(name,len(v),sum(x['pass'] and x['truth'] for x in v),sum(x['pass'] and not x['truth'] for x in v))
l=rows('study/final.jsonl')
assert len(l)==407
assert all(not x['decision']['usable'] and not x['decision']['allowPersonaWrite'] for x in l)
print('strict p95',sorted(x['findMs'] for x in l)[math.ceil(.95*len(l))-1])
print('passes',sum(x['decision'].get('probePass',False) for x in l))

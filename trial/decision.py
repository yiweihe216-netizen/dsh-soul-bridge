import json,collections
def data(prefix):
 d=json.load(open(prefix+'.summary.json'))
 return {k:x['total'] for k,x in d.items() if k!='paired'},d['paired']
def rows(p):return list(map(json.loads,open(p)))
checks=[]
for tag in ['reg42','reg43','test']:
 p='trial/'+tag
 d,ci=data(p)
 r=d['review']
 print(tag,'exact answered abstain stale falsePositive missingGold exactAndCited p95')
 for arm,t in d.items():
  print(arm,t['exact'][0],t['exact'][1]-t['abstain'][0],t['abstain'][0],t['stale'],t['falseRelease'][0],t['coverage'][1]-t['coverage'][0],t['complete'][0],t['ms'][-1])
 print(ci)
 checks.append((tag+' safe',r['stale']==0 and r['falseRelease'][0]==0 and r['cut']==0))
 if tag=='reg42':checks.append(('QQ42 floor',r['exact'][0]>=471))
 elif tag=='reg43':checks.append(('QQ43 floor',r['exact'][0]>=612))
 else:
  for baseline in ['chain','find']:
   checks.append(('vs '+baseline,ci['review-'+baseline][1]>=-2 and r['exact'][0]>=d[baseline]['exact'][0]))
  checks.append(('support',r['coverage'][2]>=.80))
  checks.append(('latency',r['ms'][-1]<250))
 why={x['blind']:x for x in rows(p+'.key.jsonl') if x['arm']=='review'}
 reasons=collections.Counter()
 for x in rows(p+'.scores'):
  if x['blind'] in why and not x['correct']:
   reasons[(x['kind'],why[x['blind']]['reason'])]+=1
 print('failures by kind and reason')
 for k,n in sorted(reasons.items()):print(*k,n)
print('checks',checks)
print('experimental only' if not all(x[1] for x in checks) else 'offline gates passed')

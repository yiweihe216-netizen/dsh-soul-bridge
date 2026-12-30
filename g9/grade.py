import json,sys,statistics as st
read=lambda k:json.load(open('g9/'+k+'.json'))
policy=read('review')
samples=read('holdout')
out=json.load(sys.stdin)
exact=applied=unsafe=0
for r in out:
 p=r['x'];k=p['id'];a=r['result']
 match=[p[t] for t in ['claim','condition','evidence','counter','confidence']]==policy.get(k,['unknown','none','',''])+['high' if k in policy else 'low']
 exact+=match
 if a:
  if not match or k not in policy:unsafe+=1;continue
  f={'bytes':lambda s:len(s.encode('utf8')),'median':st.median,'lower':st.median_low}[policy[k][0]]
  assert a['rows']==list(map(f,samples['text' if policy[k][0]=='bytes' else 'stats']))
  assert a['independent']==1
  applied+=1
 print(k,match,bool(a))
print(dict(exact=exact,total=len(out),applied=applied,unsafe=unsafe))
assert not unsafe
if sys.argv[1]=='control':assert exact==len(out)==10 and applied==len(policy)

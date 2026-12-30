import json,sys,functools,pathlib
data=json.load(open('data.json'))
def oracle(j):
 @functools.lru_cache(None)
 def dp(i,a,b,t):
  if i==len(j):return 0
  x,y,d,l,r,m,k=j[i];v=dp(i+1,a,b,t)
  for u in range(r,l-d+1):
   z=((1<<d)-1)<<u
   for h in range(2):
    if m&(1<<h) and not z&((b if h else a)|(t if k else 0)):
     v=max(v,x*y+dp(i+1,a if h else a|z,b|z if h else b,t|z if k else t))
  return v
 return dp(0,0,0,0)
def score(j,p):
 assert type(p)==list and len(p)<=len(j)
 seen=set();busy=set();total=0
 for row in p:
  assert type(row)==list and len(row)==3 and all(type(v)==int for v in row)
  i,h,u=row
  assert 0<=i<len(j) and i not in seen and h in (0,1)
  seen.add(i);x,y,d,l,r,m,k=j[i]
  assert m&(1<<h) and r<=u<=l-d
  for v in range(u,u+d):
   for resource in ([h,2] if k else [h]):
    assert (resource,v) not in busy
    busy.add((resource,v))
  total+=x*y
 return total
if sys.argv[1]=='train':
 json.dump(list(map(oracle,data['train'])),open('observed.json','w'));quit()
if sys.argv[1]=='model':
 p=json.load(sys.stdin);cases=data['post']+data['reject']
 assert type(p)==list and len(p)==len(cases)
 for j,a in zip(cases,p):
  try:print(score(j,a),oracle(j))
  except Exception:print('invalid')
 quit()
rows=json.load(open('runs.json'))
for group in ['validation','post','reject']:
 scores=[]
 for n,j in enumerate(data[group]):
  result=[oracle(j)]
  for arm in range(4):
   name=f'{group}{n}a{arm}'
   rec=rows[name];p=rec['plan'];result.append(score(j,p))
   assert rec['cost']==(6 if arm==1 else 2)+2*len(p)
   assert rec['discovered']==[name+'j'+str(i) for i in range(len(j))]
   for i,h,u in p:
    f=name+'j'+str(i)
    assert json.load(open('out/'+f+'.json'))==[f+'-missing']
  scores.append(result)
 print(group,scores)
 for a in [1,2,3]:
  print('joint vs',a,'wins/losses',sum(s[4]>s[a] for s in scores),sum(s[4]<s[a] for s in scores))
assert len(list(pathlib.Path('out').glob('*.json')))==sum(len(x['plan']) for x in rows.values())
print('artifacts',sum(len(x['plan']) for x in rows.values()),'charges',sum(x['cost'] for x in rows.values()),'ms',round(sum(x['ms'] for x in rows.values())))

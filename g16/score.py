import json,sys
r=json.load(open('out'))
data=json.load(open('post.json'))
def expected(k,a,b,fold):
 f=lambda x:x.lower() if fold else x
 ref=set(map(f,b if k=='coverage' else a))
 return [x for x in (a if k=='coverage' else b) if f(x if k=='coverage' else x[1]) not in ref]
gold=[expected(*x,True) for x in data]
base=[expected(*x,False) for x in data]
assert r['control']==r['withdrawn']==r['cold']==base
for name,v in r.items():print(name,sum(x==y for x,y in zip(v,gold)))
print('proposal matches',sum(a==b for a,b in zip(json.load(open('answers.json')),json.load(open('policy.json')))))
if sys.argv[1]=='control':assert r['learned']==gold

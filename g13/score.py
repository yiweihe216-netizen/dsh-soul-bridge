import itertools,json,sys
load=lambda k:json.load(open(k+'.json'))
def value(j,p):
 elapsed=score=0
 for i in p:
  a,b,d,l=j[i];elapsed+=d
  if elapsed<=l:score+=a*b
 return score
def oracle(j):return list(max(itertools.permutations(range(len(j))),key=lambda p:value(j,p)))
if len(sys.argv)>1:
 json.dump([[x,oracle(x)] for x in load('validation')],open('graded.json','w'));quit()
r=json.load(sys.stdin);print(r['train'])
for k,start in [('desk',0),('maintenance',4),('neutral',8)]:
 data=load(k)
 a,b=r['control'][start:start+len(data)],r['learned'][start:start+len(data)]
 assert a==[list(range(len(j))) for j in data]
 gold=list(map(oracle,data))
 for plans in (a,b):print(k,sum(p==y for p,y in zip(plans,gold)),sum(value(j,p) for j,p in zip(data,plans)))
 assert b==gold and (a==b if k=='neutral' else a!=b)

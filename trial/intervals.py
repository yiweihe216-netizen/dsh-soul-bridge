# Descriptive family bootstrap of already graded responses. No new retrieval.
import collections,random,math,json
for tag,g in [('test','trial'),('reg42','answers'),('reg43','chain')]:
 p='trial/'+tag
 mapping={x['blind']:x for x in map(json.loads,open(p+'.key.jsonl'))}
 gold={q['id']:set(q['gold']) for h in map(json.loads,open(g+'/frozen.jsonl')) for q in h['tasks']}
 groups=collections.defaultdict(lambda:collections.defaultdict(lambda:[0]*9))
 for x in map(json.loads,open(p+'.scores')):
  k=mapping[x['blind']]
  y=groups[k['arm']][x['fid']]
  pos=x['pos']
  for i,v in enumerate([1,pos,not pos,x['correct'],x['attempt'],x['stale'],pos and not gold[x['id']]<=set(k['ids']),not pos and x['attempt'],x['strict']]):y[i]+=v
 for arm,grp in sorted(groups.items()):
  rng=random.Random(44028)
  ids=sorted(grp);values=[grp[f] for f in ids]
  sums=[list(map(sum,zip(*rng.choices(values,k=len(values))))) for _ in range(3000)]
  for name,n,d in [('exact',3,0),('answer',4,0),('stale',5,0),('missing',6,1),('false',7,2),('cited',8,1)]:
   a=sorted(100*r[n]/r[d] for r in sums if r[d])
   print(tag,arm,name,len(a),round(a[math.ceil(.025*len(a))-1],3),round(a[math.ceil(.975*len(a))-1],3))

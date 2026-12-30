import json,sys,hashlib,math,pathlib
d=pathlib.Path(sys.argv[1])
def read(p):return json.load(open(p))
def rows(p):return list(map(json.loads,open('evidence/'+p+'.jsonl')))
def p95(xs):return sorted(xs)[math.ceil(.95*len(xs))-1]
def norm(s):return ''.join(c for c in s.lower() if c.isalnum())
def h(s):return hashlib.sha256(s.encode()).hexdigest()
cal={x['article'] for x in rows('calibration')}
ctx={norm(p['context']) for a in read(d/'squad.json')['data'] if h(a['title']) in cal for p in a['paragraphs']}
def mapping(lang):
 return {q['id']:(norm(p['context']),norm(q['question']),h(a['title'])) for a in read(d/('xquad.'+lang+'.json'))['data'] for p in a['paragraphs'] for q in p['qas']}
en,zh=mapping('en'),mapping('zh')
seen=set()
exc={}
for x in read('evidence/zh38.json')['results']:
 i=x['id'];c,q,a=en[i]
 flags=[x['excluded'],c in ctx,a in cal,zh[i][1] in seen]
 seen.add(zh[i][1])
 exc[i]=flags
print('overlap id context article duplicate',list(map(sum,zip(*exc.values()))))
json.dump(exc,open('evidence/exclusions.json','w'))
for v in ['38','39']:
 y=read('evidence/zh'+v+'.json')
 z=y.pop('results');print(v,y)
 for g,S in [('all',z),('clean',[x for x in z if not any(exc[x['id']])])]:
  for typ in [None,False,True]:
   Z=[x for x in S if typ==None or x['mixed']==typ]
   print(g,typ,len(Z),round(p95([x['ms'] for x in Z]),2),{k:[sum(x['i'] in x['ranks'][k][:j] for x in Z) for j in (1,5)]+[sum(not x['ranks'][k] for x in Z)] for k in Z[0]['ranks']})
A,B,C=map(rows,['37','38','39'])
assert len(A)==len(B)==len(C)==407
assert all(a['id']==b['id']==c['id'] and b['ranks']==c['ranks'] and a['ranks']['keyword']==b['ranks']['keyword'] and a['ranks']['recent']==b['ranks']['recent'] for a,b,c in zip(A,B,C))
for v,L in [('37',A),('38',B),('39',C)]:
 print(v,'p95 find/write/bytes',*[round(p95([x[k] for x in L]),2) for k in ['findMs','writeMs','size']], 'skips',sum(x['skipped'] for x in L))
 for k in (L[0]['ranks'] if v!='38' else ['direct']):
  S=[x for x in L if not x['abs']]
  for mode in ['all','reachable']:
   if mode=='reachable':S=[x for x in S if x['reachable']]
   def hit(x,n):return bool(set(x['gold'])&set(x['ranks'][k][:n]))
   def full(x):return set(x['gold'])<=set(x['ranks'][k])
   print(v,k,mode,len(S),*[sum(hit(x,n) for x in S) for n in [1,5]],sum(full(x) for x in S),end=' ')
   for kind in ['temporal-reasoning','knowledge-update','multi-session']:
    T=[x for x in S if x['kind']==kind]
    print(kind,len(T),sum(full(x) for x in T),*[sum(bool(set(x['latest'])&set(x['ranks'][k][:n])) for x in T) for n in [1,5]],end=' ')
   print()
def score(S,test):
 tp,fp,fn,tn=[sum(test(x)==a and x['decision']['usable']==b for x in S) for a,b in [(1,1),(0,1),(1,0),(0,0)]]
 print(tp,fp,fn,tn,round(tp/(tp+fp),4),round(tp/(tp+fn),4))
for S in [C,list({x['group']:x for x in sorted(C,key=lambda x:not x['abs'])}.values())]:
 print('questions',len(S),'abs',sum(x['abs'] for x in S),'candidate',sum(x['abs'] and bool(x['ranks']['direct']) for x in S),'pass',sum(x['abs'] and x['decision']['usable'] for x in S))
 score(S,lambda x:not x['abs'] and x['reachable'])
 score(S,lambda x:not x['abs'])
 score(S,lambda x:not x['abs'] and set(x['gold'])<=set(x['ranks']['direct']))
 print('passed selected turn annotated',sum(x['decision']['usable'] and x['turns'][x['decision']['index']] for x in S))

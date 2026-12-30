import json,hashlib,re,sys,collections,datetime
from pathlib import Path
H=lambda s:hashlib.sha256(s.encode()).hexdigest()
b=Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(b).hexdigest()=='d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442'
data=json.loads(b);del b
D=lambda x:datetime.datetime.strptime(re.sub(r' \(\w+\)','',x),'%Y/%m/%d %H:%M')
norm=lambda x:re.sub(r'\W','',x.casefold())
ids=set();groups=collections.defaultdict(dict);split={};seen=collections.defaultdict(set);log=[]
for q in data:
 i=q['question_id'];s='dev' if int(H(i)[:2],16)%5==0 else 'holdout'
 assert i not in ids;ids.add(i);split[i]=s
 question=H(norm(q['question']));base=i.removesuffix('_abs')
 t=D(q['question_date']);dates=list(map(D,q['haystack_dates']))
 labels=set(q['answer_session_ids']);names=q['haystack_session_ids']
 assert labels<=set(names) and len(dates)==len(names)==len(q['haystack_sessions'])
 bodies=[H(json.dumps([(r['role'],r['content']) for r in sess],ensure_ascii=False)) for sess in q['haystack_sessions']]
 g=[n for n,x in enumerate(names) if x in labels]
 for k,arr in [('question',[question]),('base',[base]),('sessions',bodies),('gold',[bodies[n] for n in g])]:
  for x in arr:seen[(k,s)].add(x)
 log.append(dict(id=i,split=s,question=question,base=base,abs=i.endswith('_abs'),duplicate=len(set(names))<len(names),future=any(d>t for d in dates),futureGold=any(dates[n]>t for n in g),sameTime=any(d==t for d in dates),allAvailable=all(any(x==l and d<=t for x,d in zip(names,dates)) for l in labels),sessionHashes=bodies,goldHashes=[bodies[n] for n in g]))
for x in log:
 s='holdout' if x['split']=='dev' else 'dev'
 for k,arr in [('question',[x['question']]),('base',[x['base']]),('sessions',x.pop('sessionHashes')),('gold',x.pop('goldHashes'))]:
  x['shared_'+k]=len(set(arr)&seen[k,s])
 x['calibrate']=x['split']=='dev' and not any(x['shared_'+k] for k in ['question','base','gold'])
 print(json.dumps(x))
for s in ['dev','holdout']:
 a=[x for x in log if x['split']==s]
 print(s,len(a),{k:sum(bool(x[k]) for x in a) for k in list(a[0])[4:]},file=sys.stderr)
print('unique normalized',len(set(x['question'] for x in log)),'unique base',len(set(x['base'] for x in log)),file=sys.stderr)
for k in ['question','base','sessions','gold']:print(k,len(seen[k,'dev']&seen[k,'holdout']),file=sys.stderr)

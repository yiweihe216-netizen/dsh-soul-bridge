import sys,json,random,math,statistics as st
p=sys.argv[1]
def rows(s):return list(map(json.loads,open(p+s)))
keys={x['blind']:x for x in rows('.key.jsonl')}
data=[dict(x,**keys[x['blind']]) for x in rows('.scores')]
arms=['empty','oracle','find','chain','review']
gold={x['id']:x for h in map(json.loads,open(sys.argv[2]+'/frozen.jsonl')) for x in h['tasks']}
def pct(z,q):return round(sorted(z)[math.ceil(q*len(z))-1],4)
def metrics(d):
 a=[x for x in d if x['pos']]; n=[x for x in d if not x['pos']]
 b=[x for x in d if x['attempt']];r=[x for x in d if not x['attempt']]
 def sumk(d,k):return sum(x[k] for x in d)
 def frac(v,z):return [v,len(z),round(v/len(z),5) if z else None]
 return dict(coverage=frac(sum(set(gold[x['id']]['gold'])<=set(x['ids']) for x in a),a),abstain=frac(len(r),d),falseRelease=frac(sumk(n,'attempt'),n),negativeWithEvidence=frac(sum(bool(x['ids']) for x in n),n),exact=frac(sumk(d,'correct'),d),positive=frac(sumk(a,'correct'),a),refusalRecall=frac(sumk(n,'correct'),n),refusalPrecision=frac(sumk(n,'correct'),r),miss=frac(len(a)-sumk(a,'attempt'),a),stale=sumk(d,'stale'),wrong=len(b)-sumk(b,'correct'),complete=frac(sumk(a,'strict'),a),cites=frac(sumk(b,'cites'),b),cut=sumk(d,'cut'),ms=[pct([x[k] for x in d],q) for k in ['lookup','ms'] for q in [.5,.95]])
out={}
for arm in arms:
 d=[x for x in data if x['arm']==arm]
 assert len({x['id'] for x in d})==len(d)==len(data)//5
 out[arm]=dict(total=metrics(d),byKind={k:metrics([x for x in d if x['kind']==k]) for k in sorted(set(x['kind'] for x in d))})
 print(arm,out[arm]['total'])
families=sorted({x['fid'] for x in data})
out['paired']={}
for u,v in [('review','find'),('review','chain'),('review','oracle')]:
 rng=random.Random(44028)
 def acc(f,a):return st.mean(x['correct'] for x in data if x['fid']==f and x['arm']==a)
 delta=[100*(acc(f,u)-acc(f,v)) for f in families]
 sim=[st.mean(rng.choices(delta,k=len(delta))) for _ in range(3000)]
 out['paired'][u+'-'+v]=[round(st.mean(delta),4),pct(sim,.025),pct(sim,.975)]
print(out['paired'])
json.dump(out,open(p+'.summary.json','w'),indent=2)

cost=json.load(open(p+'.cost.json'))
for v in [43,44]:
 rowsv=[x for x in cost['resources'] if x['version']==v]
 print(v,'mean SQLite bytes',st.mean(x['bytes'] for x in rowsv),'mean write ms',st.mean(x['write'] for x in rowsv))
print('joint max RSS KiB',cost['maxRSS'])

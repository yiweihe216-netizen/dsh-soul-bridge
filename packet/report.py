import json,sys,collections,math
p,c=sys.argv[1:]
def rows(s):return map(json.loads,open(p+'.'+s))
g={x['id']:x for h in map(json.loads,open(c+'/frozen.jsonl')) for x in h['tasks']}
k={x['blind']:x for x in rows('key.jsonl')}
b={x['blind']:x for x in rows('blind.jsonl')}
data=[{**x,**k[x['blind']],'refs':b[x['blind']]['cites'],'gold':set(g[x['id']]['gold'])} for x in rows('scores')]
print(c,'maxRSS KiB',json.load(open(p+'.cost.json'))['maxRSS'])
print('arm n exact attempted stale falseAccept cut fullPositive positives citedGold citedTotal P50ms P95ms')
for arm in ['empty','oracle','find','review','packet','manual']:
 a=[r for r in data if r['arm']==('packet' if arm=='manual' else arm)]
 t=sorted(r['ms'] for r in a)
 full=sum(r['pos'] and r['gold']<=set([m[0] for m in r['manual']] if arm=='manual' else r['ids']) for r in a)
 if arm=='manual':
  print('manual incl unverified full',full,'top5',sum(r['pos'] and r['gold']<={m[0] for m in r['manual'][:5]} for r in a));continue
 print(arm,len(a),sum(r['correct'] for r in a),sum(r['attempt'] for r in a),sum(r['stale'] for r in a),sum(not r['pos'] and r['attempt'] for r in a),sum(r['cut'] for r in a),full,sum(r['pos'] for r in a),sum(len(r['gold']&set(r['refs'])) for r in a),sum(len(r['refs']) for r in a),*[round(t[math.ceil(len(t)*q)-1],3) for q in [.5,.95]])
lookup={(r['id'],r['arm']):r for r in data}
fail=collections.Counter()
for r in a:
 if r['correct']:continue
 i=r['id'];gold=r['gold']
 stage='missing' if not gold<={m[0] for m in r['manual']} else 'withheld' if not gold<=set(r['ids']) else 'proxy'
 fail[(r['kind'],stage,r['reason'],len(gold),g[i]['cut'],lookup[i,'oracle']['correct'],gold<=set(lookup[i,'find']['ids']))]+=1
print('kind stage reason sources cutoff oracleCorrect findFull count')
for key,n in fail.items():print(*key,n)

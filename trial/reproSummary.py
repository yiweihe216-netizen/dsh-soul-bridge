import json,collections
d=collections.defaultdict(list)
for line in [*open('trial/repro.jsonl'),*open('trial/pressure.jsonl')]:
 r=json.loads(line)
 d[r['mode']]+=r['probes']
for m,T in d.items():
 print(m,len(T),collections.Counter(x['reason'] for x in T),'integrity',sum(x['rows']==2 and x['integrity']=='ok' for x in T),'max wall ms',round(max(x['elapsed'] for x in T),2),'max CPU',round(max(x['cpu'] for x in T),2))

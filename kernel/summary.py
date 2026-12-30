import sys,json,math
def pct(v,q):return round(sorted(v)[math.ceil(q*len(v))-1],3)
for path in sys.argv[1:]:
 for d in map(json.loads,open(path)):
  print(path,d['n'],'write/open ms',round(d['writeMs']),round(d['openMs'],2),'db/peak/RSS MiB',*[round(x/1048576,2) for x in [d['bytes'],d['peak'],d['rssKiB']*1024]])
  for group in ['all','zh','en','mix']:
   z=[r for r in d['results'][:-1] if group=='all' or r['lang']==group]
   print(group,len(z),sum(x['i'] in x['ranks'][:1] for x in z),sum(x['i'] in x['ranks'] for x in z),sum(x['cut'] for x in z),*[pct([x['ms'] for x in z],p) for p in [.5,.95]])
  x=d['results'][-1]
  print('dense',x['cut'],round(x['ms'],2),x.get('reason','-'))

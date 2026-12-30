import json,sys,statistics
for f in sys.argv[1:]:
 rows=[json.loads(l) for l in open(f)]
 print(f,len(rows),'future',sum(x['future'] for x in rows),'dup',sum(x['duplicates']>0 for x in rows),'skips',sum(x['skipped'] for x in rows))
 for key in ('bytes','writeMs','findMs','dateMs','keyMs'):
  a=sorted(x[key] for x in rows);print(key,round(statistics.median(a),3),round(a[int(.95*len(a))],3))
 for t in ['all','multi-session','temporal-reasoning','knowledge-update','abstention']:
  sub=[x for x in rows if (x['type']!='abstention' if t=='all' else x['type']==t)]
  for k in rows[0]['scores']:
   vals=[x['scores'][k] for x in sub]; total=len(vals)
   print(t,k,total,*[str(round(sum(v.get(key,0) for v in vals),3)) for key in ('h1','h3','h5','recall','all','latest1','latest5','empty','future')])

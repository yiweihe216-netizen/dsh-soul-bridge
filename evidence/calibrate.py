import sys,json
data=list(map(json.loads,open(sys.argv[1])))
def stats(gate):
 tp=sum(bool(gate(r) and r['truth']) for r in data);fp=sum(bool(gate(r) and not r['truth']) for r in data)
 p=sum(x['truth'] for x in data);n=len(data)-p
 return dict(tp=tp,fp=fp,fn=p-tp,tn=n-fp,precision=tp/max(tp+fp,1),recall=tp/p,fpr=fp/n,balanced=(tp/p+1-fp/n)/2)
print('n',len(data),'articles',len(set(x['article'] for x in data)),'filtered',sum(not x['added'] for x in data))
print('candidate',stats(lambda x:x['candidate']))
if len(sys.argv)>2:
 print('frozen',stats(lambda x:x['pass']))
else:
 rows=[(cut,stats(lambda x:x['score']>=cut)) for cut in range(45,96,5)]
 for k,v in rows:print(k,v)
 ok=[r for r in rows if r[1]['precision']>=.75 and r[1]['fpr']<=.25]
 print('selected',max(ok or rows,key=lambda r:(r[1]['recall' if ok else 'balanced'],r[0]))[0])

import sys,json
data=list(map(json.loads,open(sys.argv[1])))
P=sum(x['truth'] for x in data)
res=[]
for k in range(5,100,5):
 t=sum(x['truth'] and x['score']>=k for x in data)
 n=sum(x['score']>=k for x in data)
 print(k,t,n-t,round(t/max(1,n),4),round(t/P,4),round(1-n/len(data),4))
 if t/P>=.60:res.append((t/n,t,k))
if len(sys.argv)>2:print('selected',max(res)[2])

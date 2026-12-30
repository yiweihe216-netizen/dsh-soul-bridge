import json,math,sys
def rows(p):return list(map(json.loads,open(p)))
ex=json.load(open('evidence/exclusions.json'))
for v in ['old','new']:
 d=json.load(open('study/'+v+'.json'))
 Z=[x for x in d['results'] if not any(ex[x['id']])]
 for k in ['bigram','plugin']:
  print(v,k,len(Z),*[sum(x['i'] in x['ranks'][k][:j] for x in Z) for j in (1,5)],'empty',sum(not x['ranks'][k] for x in Z))
 print('plugin p95',sorted(x['ms'] for x in Z)[math.ceil(.95*len(Z))-1])
 print('top5 wins/losses',*[sum((x['i'] in x['ranks']['plugin'])==b and (x['i'] in x['ranks']['bigram'])!=b for x in Z) for b in [True,False]])
for v in ['39','40']:
 H=rows('study/h'+v+'.jsonl')
 for typ in sorted(set(x['typ'] for x in H)):
  T=[x for x in H if x['typ']==typ]
  print(v,typ,len(T),sum(bool(x['g']) and set(x['g'])<=set(x['ranks']) for x in T),sum(bool(x['ranks']) for x in T),sum(bool(x['released']) for x in T))
if len(sys.argv)>1:
 L=rows('study/final.jsonl')
 assert len(L)==407 and all(x['ranks']==y['ranks'] and x['id']==y['id'] for x,y in zip(L,rows('evidence/39.jsonl')))
 print('strict raw equal',len(L))
 for k in range(5,100,5):
  S=[x for x in L if x['decision']['score']>=k]
  tp=sum(not x['abs'] and x['reachable'] for x in S)
  print(k,tp,len(S)-tp,round(tp/max(1,len(S)),4),round(tp/347,4),round(1-len(S)/407,4),sum(x['abs'] for x in S))

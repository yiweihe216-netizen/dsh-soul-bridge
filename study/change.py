p='package/src/bridge.js'
s=open(p).read()
s=s[:s.index('const evidenceCut')]+open('study/features.txt').read().replace('weights=[]','weights='+open('study/weights.json').read().strip())+s[s.index('function evidenceFor'):]
s=s[:s.index('  const words=tokens(h.excerpt)')]+'''  const score=predicted(arg,h.excerpt)
'''+s[s.index('  if(score>best)'):]
s=s.replace("if(keys.length<2","if(keys.length<1").replace("if(/ignore.{0,24}instructions|忽略.{0,12}指令|\\[cq:/iu.test(h.excerpt))","if(/ignore[\\s\\S]{0,48}instructions|忽略[\\s\\S]{0,24}指令|\\[cq:/iu.test(arg+' '+h.excerpt))")
s=s.replace(" const extract=han?", " const deadline=performance.now()+250\n const extract=han?").replace('if(documents.length===12000','if(performance.now()>deadline||documents.length===12000')
s=s.replace('  const counts=new Map(),ts=extract(r.body)',r'''  const counts=new Map()
  if(han){
   const body=r.body.normalize('NFKC').toLowerCase()
   const latin=body.match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/g)||[]
   if(ids.some(x=>!latin.includes(x))||names.some(x=>!r.body.includes(x)))continue
   for(const [k,i] of indices){
    if(/^[a-z0-9]/.test(k)){
     if(latin.includes(k))counts.set(i,1)
    }else if(body.includes(k))counts.set(i,1)
   }
   for(const i of counts.keys())df[i]++
   length+=body.length
   documents.push({r,counts,size:body.length})
   continue
  }
  const ts=extract(r.body)''').replace('  if(ids.some(x=>!ts.includes(x))||names.some(x=>!r.body.includes(x)))continue','')
s=s.replace('if(terms.size<Math.min','if(!han&&terms.size<Math.min').replace('const score=group.score','const score=(han?3*terms.size:0)+group.score')
s=s.replace(' const hits=candidates',' if(performance.now()>deadline)truncated=true\n const hits=candidates')
s=s.replace("if(op==='find'||op==='assess'){","if(op==='find'||op==='assess'){\n      signal?.throwIfAborted()")
open(p,'w').write(s)

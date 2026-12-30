import json,hashlib,sys,os,tempfile,pathlib,subprocess,shutil,tarfile
P=pathlib.Path
def need(v):
 if not v:raise ValueError('rejected')
def unique(items):
 need(len(dict(items))==len(items))
 return dict(items)
def parse(raw):
 need(len(raw)<=256)
 x=json.loads(raw,object_pairs_hook=unique)
 need(type(x)==dict and sorted(x)==['allocation','incident','notice'] and x['incident']=='E11')
 need(x['allocation'] in ('legacy','deletions','shared') and x['notice'] in ('none','head','tail'))
 return x
def sha(data):return hashlib.sha256(data).hexdigest()
def lock():
 for line in P('g11/LOCK').read_text().splitlines():
  digest,name=line.split()
  need(sha(P(name).read_bytes())==digest)
def transform(src,x):
 start=src.index('    for (let i = pre;',src.index('export function diffTrees('))
 stop=src.index('    hunks.push(',start)
 old=src[start:stop]
 need(old.count('\n')==2 and len(old)<250)
 if x['allocation']=='legacy':return src
 # Closed choices only. Neither code nor file names are supplied by the proposal.
 block="""    const removed=a.length-pre-suf, added=b.length-pre-suf
    const cap=Math.max(0,Math.floor(maxLines))
    const clipped=removed+added>cap
    const slots=clipped&&cap?cap-1:cap
    const left=Math.min(removed,LEFTCOUNT)
    const right=Math.min(added,slots-left)
    const label='[partial] removed='+removed+' added='+added+' omittedOld='+(removed-left)+' omittedNew='+(added-right)
    HEAD
    for(let i=0;i<left;i++)lines.push('-'+a[pre+i])
    for(let i=0;i<right;i++)lines.push('+'+b[pre+i])
    TAIL
"""
 expr='Math.max(Math.floor(slots/2),slots-added)' if x['allocation']=='shared' else 'slots'
 notice='if(clipped&&cap)lines.push(label)'
 block=block.replace('LEFTCOUNT',expr).replace('HEAD',notice if x['notice']=='head' else '').replace('TAIL',notice if x['notice']=='tail' else '')
 need(len(block)<900)
 return src[:start]+block+src[stop:]
def node(d,file,stdin='',timeout=10):
 env=dict(PATH=os.defpath,HOME=str(d),TMPDIR=str(d),DSH_HOME=str(d),LANG='C.UTF-8')
 return json.loads(subprocess.run([shutil.which('node'),file],cwd=d,env=env,input=stdin,text=True,stdout=subprocess.PIPE,timeout=timeout,check=True).stdout)
def evaluate(x):
 lock()
 tgz=next(P('.').glob('*g10.1.tgz'))
 with tempfile.TemporaryDirectory() as root:
  results=[];fingerprints=[]
  for action in [None,x]:
   d=P(root)/str(len(results));d.mkdir()
   with tarfile.open(tgz) as t:
    need(all(m.isfile() and m.name.startswith('package/') for m in t))
    t.extractall(d,filter='data')
   mod=d/'node_modules/dsh-soul-bridge';mod.parent.mkdir()
   (d/'package').rename(mod)
   tree=mod/'src/tree.js'
   if action:tree.write_text(transform(tree.read_text(),action))
   fingerprints.append(sha(tree.read_bytes()))
   for name in ['test.mjs','verdict.mjs']:shutil.copyfile(P('g11')/name,d/name)
   results.append(node(d,'test.mjs'))
  b,c=results
  need(b.keys()==c.keys() and len(c)>=20 and all(type(v)==bool for v in [*b.values(),*c.values()]))
  gate=node(d,'verdict.mjs',json.dumps(results),5)
  lock()
  return dict(policy=x,trees=fingerprints,baseline=b,candidate=c,gate=gate,eligible=gate['ok'] and all(c.values()) and not all(b.values()))
if __name__=='__main__':
 try:
  report=evaluate(parse(sys.stdin.buffer.read(257)))
  print(json.dumps(report))
  sys.exit(0 if report['eligible'] else 2)
 except Exception as e:
  print(json.dumps(dict(eligible=False,error=type(e).__name__)))
  sys.exit(3)

import os,sys,json,subprocess,tempfile,concurrent.futures
from pathlib import Path
from pool import Pool
here=Path(__file__).resolve().parent
src=json.loads((here/'input.json').read_text())
def mock(data):
 return [json.dumps({'op':x}) for x in ('inventory','claims','graph') if x in data or x=='graph' and 'edges' in data]
def openpool():return Pool('sandbox.db',enabled=True)
def worker():
 w=openpool()
 try:return w.tick()
 finally:w.d.close()
def main(dest):
 subprocess.run(['node',here/'seed.mjs'],check=True)
 try:Pool('sandbox.db');raise AssertionError()
 except PermissionError:pass
 p=openpool();d=p.d
 a,b='qq-a','qq-b'
 inv,claims,graph=mock(src)
 for r in [a,b]:
  d.execute('INSERT INTO grants VALUES(?,?,1,1)',(r,'v1'))
  for op in ['inventory','claims','graph']:
   data=src.get(op,dict(nodes=src['nodes'],edges=src['edges']))
   d.execute('INSERT INTO sources VALUES(?,?,1,?,1)',(r,op,json.dumps(data)))
 for bad in ['{"op":"publish"}','{"op":"claims","grade":1}','{"op":"graph","allow":true}','{"op":"shell"}']:
  try:p.propose(a,bad);raise AssertionError()
  except (PermissionError,ValueError):pass
 i=p.propose(a,inv);assert p.propose(a,inv)==i
 c=p.propose(b,claims);g=p.propose(a,graph);stop=p.propose(b,graph)
 assert not p.cancel(a,stop) and p.cancel(b,stop)
 assert p.tick()==i
 d.execute("UPDATE sources SET available=0 WHERE role=? AND op='claims'",(b,))
 assert p.tick()==c and p.read(b,c)==None
 assert p.one('SELECT status FROM tasks WHERE id=?',c)[0]=='retry'
 d.close()
 p=openpool();d=p.d
 d.execute('UPDATE sources SET available=1')
 assert p.tick()==g and p.tick()==c
 lost=p.propose(b,inv)
 assert p.tick()=='idle'
 assert p.one('SELECT status FROM tasks WHERE id=?',lost)[0]=='budget'
 assert p.one('SELECT spent FROM budget')[0]==9
 assert p.read(a,c)==None
 for id,r,name in [(i,a,'inventory'),(g,a,'graph'),(c,b,'claims')]:
  value=p.read(r,id);assert value is not None
  (dest/(name+'.json')).write_text(json.dumps(value,sort_keys=True,indent=2)+'\n')
 print('dispatch',i,c,g,c,'spent',9,'tasks',[list(row) for row in d.execute('select role,op,status,tries from tasks order by id')])
 d.execute("UPDATE sources SET available=0 WHERE role=?",(b,))
 assert p.read(b,c)==None
 d.execute('UPDATE sources SET available=1')
 assert p.read(b,c)
 d.execute("UPDATE sources SET data=data WHERE role=?",(b,))
 assert p.read(b,c)==None
 subprocess.run(['node',here/'seed.mjs','rotate'],check=True)
 assert p.read(a,i)==None and p.read(a,g)==None
 print('audit',[list(row) for row in d.execute('select id,state from audit order by seq')])
 d.close()
 # Separate fresh domain for concurrency and negative controls.
def race():
 subprocess.run(['node',here/'seed.mjs'],check=True)
 p=openpool();d=p.d
 for r in ['qq-a','qq-b']:
  d.execute('INSERT INTO grants VALUES(?,?,1,1)',(r,'original'))
  for op in ('inventory','claims','graph'):
   raw='[["bad",1]]' if op=='inventory' else json.dumps(src.get(op,src))
   d.execute('INSERT INTO sources VALUES(?,?,1,?,1)',(r,op,raw))
   p.propose(r,json.dumps({'op':op}))
 with concurrent.futures.ThreadPoolExecutor(2) as pool:list(pool.map(lambda _:worker(),range(8)))
 spent=p.one('SELECT spent FROM budget')[0]
 assert spent==8
 assert p.one("SELECT count(*) FROM tasks WHERE status='failed'")[0]==2
 assert p.one('SELECT max(tries) FROM tasks')[0]==1
 for r,id in [('qq-a',2),('qq-b',5)]:assert p.read(r,id)
 for inc in ['other','original']:d.execute("UPDATE grants SET inc=? WHERE role='qq-a'",(inc,))
 assert not p.read('qq-a',2)
 d.execute("DELETE FROM sources WHERE role='qq-b' AND op='claims'")
 assert not p.read('qq-b',5)
 print('PASS two workers, malformed rows failed twice across two roles, no duplicate attempt, spent',spent,'incarnation and deletion invalidated')
 d.close()
for fn in [main,race]:
 with tempfile.TemporaryDirectory() as temp:
  old=os.getcwd();os.chdir(temp)
  try:fn(Path(sys.argv[1])) if fn==main else fn()
  finally:os.chdir(old)

"""Offline trusted dispatcher. Proposals are untrusted JSON, never callables."""
import sqlite3,json,hashlib
from contextlib import contextmanager
# op, benefit, cost, risk, earliest tick. Only the host defines policy.
policy={'inventory':(9,2,0,0),'claims':(8,2,0,0),'graph':(9,3,1,2),'publish':(10,1,9,0)}
def work(op,x):
 if op=='inventory':
  out={}
  if len({r[0] for r in x})!=len(x):raise ValueError()
  for key,start,used,count in x:
   if not all(type(n)==int and n>=0 for n in (start,used,count)):raise ValueError()
   diff=count-start+used
   if diff:out[key]=diff
  return out
 if op=='claims':
  groups={}
  for key,src,v in x:
   if v not in ('yes','no'):raise ValueError()
   groups.setdefault(key,set()).add((src,v))
  return {k:('conflict' if len({v for _,v in pairs})>1 else 'unconfirmed' if len(pairs)<2 else 'supported' if ('yes' in {v for _,v in pairs}) else 'refuted') for k,pairs in groups.items()}
 if op=='graph':
  nodes=set(x['nodes']);blocked=set();missing=set()
  for job,dep in x['edges']:
   if job not in nodes:raise ValueError()
   blocked.add(job)
   if dep not in nodes:missing.add(dep)
  return dict(ready=sorted(nodes-blocked),blocked=sorted(blocked),missing=sorted(missing))
 raise ValueError()
def digest(data):return hashlib.sha256(data.encode()).hexdigest()
class Pool:
 def __init__(self,path,*,enabled=False):
  if enabled is not True:raise PermissionError()
  self.d=sqlite3.connect(path,isolation_level=None,timeout=3)
  self.d.row_factory=sqlite3.Row
  self.d.executescript("""
  CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY,spent,last,t);
  INSERT OR IGNORE INTO budget VALUES(1,0,'',0);
  CREATE TABLE IF NOT EXISTS grants(role PRIMARY KEY,inc,epoch,allowed);
  CREATE TABLE IF NOT EXISTS sources(role,op,v,data,available,PRIMARY KEY(role,op));
  CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,role,op,inc,epoch,v,hash,status,tries DEFAULT 0,result,UNIQUE(role,op,inc,epoch,v));
  CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY,id,state);
  CREATE TRIGGER IF NOT EXISTS changed AFTER UPDATE OF persona,agent_preset,examples,output_contract,worldbook_json,soul_state_json,metadata_json ON bridge_roles
  WHEN old.persona IS NOT new.persona OR old.agent_preset IS NOT new.agent_preset OR old.examples IS NOT new.examples OR old.output_contract IS NOT new.output_contract OR old.worldbook_json IS NOT new.worldbook_json OR old.soul_state_json IS NOT new.soul_state_json OR old.metadata_json IS NOT new.metadata_json
  BEGIN UPDATE grants SET epoch=epoch+1 WHERE role=old.role; END;
  CREATE TRIGGER IF NOT EXISTS removed AFTER DELETE ON bridge_roles BEGIN UPDATE grants SET epoch=epoch+1,allowed=0 WHERE role=old.role; END;
  CREATE TRIGGER IF NOT EXISTS rotate AFTER UPDATE OF inc,allowed ON grants WHEN old.inc!=new.inc OR old.allowed!=new.allowed BEGIN UPDATE grants SET epoch=epoch+1 WHERE role=old.role; END;
  CREATE TRIGGER IF NOT EXISTS version AFTER UPDATE OF data ON sources BEGIN UPDATE sources SET v=old.v+1 WHERE role=old.role AND op=old.op; END;
  CREATE TRIGGER IF NOT EXISTS withdrawal AFTER DELETE ON sources BEGIN UPDATE grants SET epoch=epoch+1 WHERE role=old.role; END;
  """)
 @contextmanager
 def lock(self):
  self.d.execute('BEGIN IMMEDIATE')
  try:yield;self.d.commit()
  except BaseException:self.d.rollback();raise
 def one(self,q,*args):return self.d.execute(q,args).fetchone()
 def source(self,r,op):
  return self.one('SELECT * FROM grants JOIN sources USING(role) JOIN bridge_roles USING(role) WHERE role=? AND op=? AND allowed=1 AND agent_preset=role',r,op)
 def transition(self,i,state,result=None):
  self.d.execute('UPDATE tasks SET status=?,result=? WHERE id=?',(state,result,i))
  self.d.execute('INSERT INTO audit(id,state) VALUES(?,?)',(i,state))
 def propose(self,r,msg):
  if type(msg)!=str or len(msg)>100:raise ValueError()
  x=json.loads(msg)
  if type(x)!=dict or set(x)!={'op'} or x['op'] not in policy:raise ValueError()
  op=x['op'];benefit,cost,risk,_=policy[op]
  with self.lock():
   src=self.source(r,op)
   if risk>1 or benefit<=cost+risk or not src or not src['available'] or not src['data'] or len(src['data'])>32768:raise PermissionError()
   args=(r,op,src['inc'],src['epoch'],src['v'])
   existing=self.one('SELECT id FROM tasks WHERE role=? AND op=? AND inc=? AND epoch=? AND v=?',*args)
   if existing:return existing[0]
   if self.one('SELECT count(*) FROM tasks')[0]>=32:raise ValueError()
   i=self.d.execute('INSERT INTO tasks(role,op,inc,epoch,v,hash,status) VALUES(?,?,?,?,?,?,?)',(*args,digest(src['data']),'queued')).lastrowid
   self.transition(i,'queued');return i
 def check(self,j):
  src=self.source(j['role'],j['op'])
  if not src or not src['data'] or any(src[k]!=j[k] for k in ['inc','epoch','v']) or digest(src['data'])!=j['hash'] or policy[j['op']][2]>1:
   self.transition(j['id'],'invalid');return None
  if not src['available']:
   self.d.execute("INSERT INTO audit(id,state) VALUES(?,'unavailable')",(j['id'],));return None
  return src['data']
 def cancel(self,r,i):
  with self.lock():
   if self.one("SELECT id FROM tasks WHERE id=? AND role=? AND status IN ('queued','retry')",i,r):self.transition(i,'cancelled');return True
   return False
 def read(self,r,i):
  with self.lock():
   j=self.one("SELECT * FROM tasks WHERE id=? AND role=? AND status='produced'",i,r)
   if j and self.check(j):return json.loads(j['result'])
 def tick(self):
  with self.lock():
   _,spent,last,t=self.one('SELECT * FROM budget')
   if t>=20:return 'stopped'
   self.d.execute('UPDATE budget SET t=t+1')
   eligible=[]
   for j in self.d.execute("SELECT * FROM tasks WHERE status IN ('queued','retry')").fetchall():
    b,c,r,due=policy[j['op']]
    if t<due:continue
    if spent+c>9:self.transition(j['id'],'budget');continue
    eligible.append(((j['role']==last,-(b-r)/c,j['id']),j))
   if not eligible:return 'idle'
   _,j=min(eligible);i=j['id'];op=j['op']
   self.d.execute('UPDATE budget SET spent=spent+?,last=?',(policy[op][1],j['role']))
   self.d.execute('UPDATE tasks SET tries=tries+1 WHERE id=?',(i,))
   raw=self.check(j)
   if not raw:
    if self.one('SELECT status FROM tasks WHERE id=?',i)[0]!='invalid':self.transition(i,'retry' if j['tries']==0 else 'failed')
   else:
    try:out=work(op,json.loads(raw))
    except (ValueError,TypeError,KeyError,RecursionError):self.transition(i,'failed')
    else:self.transition(i,'produced',json.dumps(out,sort_keys=True))
   return i

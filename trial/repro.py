import tempfile,subprocess,os,sys,pathlib,json,re,shutil
P=pathlib.Path
with tempfile.TemporaryDirectory() as temp:
 d=P(temp)
 for k in ['package','chain']:
  shutil.copytree(k,d/k)
 for name in ['bridge','util']:shutil.copyfile('trial/qq43/package/src/'+name+'.js',d/'package/src'/(name+'.js'))
 s=P('trial/migration43.txt').read_text()
 probe="""{const time=performance.now(),cpu=process.cpuUsage(),check=await ask(db),used=process.cpuUsage(cpu)
 console.log('PROBE '+JSON.stringify({elapsed:performance.now()-time,cpu:(used.user+used.system)/1000,reason:check.reason,n:check.hits.length,integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,rows:db.prepare('SELECT COUNT(*) n FROM bridge_history_v2').get().n}))
 assert.equal(check.hits.length,2,check.reason)}"""
 s=s.replace('{const check=await ask(db);assert.equal(check.hits.length,2,check.reason)}',probe,1)
 for i in range(12):(d/f'm{i}.mjs').write_text(s)
 delay="""import {DatabaseSync} from 'node:sqlite'
const prep=DatabaseSync.prototype.prepare
let pending=true
DatabaseSync.prototype.prepare=function(sql,...args){
 if(pending&&sql.startsWith('SELECT h.sid,h.seq,h.stamp,h.role,substr')){
  pending=false
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,Number(process.env.DELAY))
 }
 return prep.call(this,sql,...args)
}
"""
 (d/'pause.mjs').write_text(delay)
 for mode,count,parallel,delayms in [('default',3,0,0),('fixed2',3,2,0),('cpu1',3,12,0),('pause80',1,2,80),('pause280',1,2,280)]:
  for run in range(count):
   cmd=['node','--import','./pause.mjs','--test','--test-reporter=tap','--test-name-pattern=migration, rollback']
   if parallel:cmd+=['--test-concurrency='+str(parallel)]
   if mode=='cpu1':cmd=['taskset','-c',str(min(os.sched_getaffinity(0)))]+cmd
   p=subprocess.run(cmd+[f'm{i}.mjs' for i in range(4 if delayms else 12)],cwd=d,env=dict(os.environ,DELAY=str(delayms)),text=True,capture_output=True)
   rows=[json.loads(x) for x in re.findall(r'PROBE (\{.*?\})',p.stdout)]
   print(json.dumps(dict(mode=mode,run=run,code=p.returncode,probes=rows,failures=[x[:120] for x in p.stdout.splitlines() if 'not ok ' in x or 'error:' in x][:30])),flush=True)

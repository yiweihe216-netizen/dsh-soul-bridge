import sys,tempfile,subprocess,pathlib,json,time
for n in [1000,12000,12001,50000]:
 with tempfile.TemporaryDirectory() as td:
  d=pathlib.Path(td)
  with tempfile.TemporaryFile() as out:
   p=subprocess.Popen(['node','kernel/bench.mjs',sys.argv[1],str(n),str(d/'db')],stdout=out)
   peak=0
   while p.poll()==None:
    try: peak=max(peak,sum(f.stat().st_size for f in d.iterdir()))
    except FileNotFoundError:pass
    if peak>1024**3:p.kill();raise RuntimeError('disk cap')
    time.sleep(.02)
   assert p.returncode==0
   out.seek(0)
   print(json.dumps(dict(json.load(out),peak=peak)),flush=True)

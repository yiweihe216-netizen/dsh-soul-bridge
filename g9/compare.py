import re,sys,json
def normalize(file):
 lines=open(file).readlines()
 if lines[0].startswith('independent measurement'):lines.pop(0)
 rows=json.loads(lines.pop(0))
 for r in rows:
  if r['result']:assert re.fullmatch('[0-9a-f]{64}',r['result'].pop('noteHash'))
 return rows,lines
assert normalize(sys.argv[1])==normalize(sys.argv[2])

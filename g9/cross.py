import statistics,json,subprocess
# Counterexample to interchangeability of size metrics in capacity statistics.
texts=['云','aa','z']
utf=list(map(lambda x:len(x.encode('utf8')),texts))
units=json.loads(subprocess.check_output(['node','-e','console.log(JSON.stringify(JSON.parse(process.argv[1]).map(x=>x.length)))',json.dumps(texts)]))
assert statistics.median(utf)!=statistics.median(units)
print('independent measurement',utf,units,statistics.median(utf),statistics.median(units))

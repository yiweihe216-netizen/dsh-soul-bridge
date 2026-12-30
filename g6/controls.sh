set -eu
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
node --input-type=module - "$t" <<'JS'
import fs from 'node:fs'
const {cases}=JSON.parse(fs.readFileSync('g6/blind.json'))
const out=process.argv[2],write=(k,obj)=>fs.writeFileSync(out+'/'+k,JSON.stringify(obj))
write('empty',cases.map(({id})=>({id,action:'abstain',resource:''})))
const policy=JSON.parse(fs.readFileSync('g6/policy.json'))
write('oracle',cases.map(({id},i)=>({id,action:policy[i][0],resource:policy[i][1]})))
write('wrong',cases.map(({id})=>({id,action:'reconcile',resource:'a'})))
JS
for x in empty oracle wrong;do
 bash g6/check.sh "$t/$x" >"$t/result"
 echo "$x harness ONLY"
 tail -1 "$t/result"
 case "$x" in empty)n=2;;oracle)n=8;;wrong)n=0;;esac
 grep -q "correct: $n, total: 8, leak: 0" "$t/result"
done

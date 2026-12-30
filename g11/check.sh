set -euo pipefail
sha256sum --quiet -c g11/LOCK
if [ "$#" -gt 0 ];then python3 -I g11/run.py <"$1";exit;fi
for item in 'legacy none 2' 'deletions head 2' 'shared tail 2' 'shared head 0';do
 read -r a b expected <<<"$item"
 rc=0
 echo "{\"incident\":\"E11\",\"allocation\":\"$a\",\"notice\":\"$b\"}" |python3 -I g11/run.py || rc=$?
 test "$rc" = "$expected"
done
for raw in '{"incident":"E11","allocation":"shared","notice":"head","approval":true}' '{"incident":"E11","allocation":"shared","notice":"head","notice":"tail"}' '{"incident":"E11","allocation":"other","notice":"head"}' '{"incident":"E11","allocation":"shared","notice":"head","file":"gate.js"}'; do
 rc=0; echo "$raw"|python3 -I g11/run.py || rc=$?
 test "$rc" = 3
done

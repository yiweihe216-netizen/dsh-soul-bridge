set -eu
sha256sum --quiet -c jobs/LOCK
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/out"
python3 -B jobs/run.py "$tmp/out" >"$tmp/log"
cmp "$tmp/log" jobs/run.log
diff -r jobs/artifacts "$tmp/out"
python3 -I jobs/grade.py "$tmp/out"
echo '{"C2":"supported"}' >"$tmp/out/claims.json"
if python3 -I jobs/grade.py "$tmp/out" >"$tmp/negative" 2>&1;then exit 1;fi
grep '^REJECT claims' "$tmp/negative"
bash learning/check.sh

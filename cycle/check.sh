set -eu
sha256sum --quiet -c cycle/LOCK
out=$(mktemp)
trap 'rm -f "$out"' EXIT
node cycle/run.mjs >"$out"
cmp "$out" cycle/result.log
cat "$out"

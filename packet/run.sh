set -eu
sha256sum --quiet -c trial/LOCK packet/{LOCK,BUILD,TARBALL}
tmp=$(mktemp -d)
tar -xzf *qq.45.tgz -C "$tmp"
python3 packet/make.py | cmp - packet/frozen.jsonl
for c in answers chain trial packet; do
 p="${1:-$tmp}/$c"
 node packet/run.mjs "$tmp" holdout "$p" "$c"
 python3 trial/score.py holdout "$p" "$c" >"$p.scores"
 python3 packet/report.py "$p" "$c" >"$p.log"
 cat "$p.log"
 if [ -z "${1:-}" ];then
  cmp "$p.blind.jsonl" "packet/$c.blind.jsonl"
  cmp "$p.scores" "packet/$c.scores"
 fi
done

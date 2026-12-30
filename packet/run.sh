set -eu
sha256sum --quiet -c trial/LOCK packet/{LOCK,BUILD,TARBALL}
tmp=$(mktemp -d)
tar -xzf *qq.46.tgz -C "$tmp"
python3 packet/make.py | cmp - packet/frozen.jsonl
for c in answers chain trial packet; do
 p="${1:-$tmp}/$c"
 node packet/run.mjs "$tmp" holdout "$p" "$c"
 python3 trial/score.py holdout "$p" "$c" >"$p.scores"
 python3 packet/report.py "$p" "$c" >"$p.log"
 cat "$p.log"
done
base=$(realpath "${1:-$tmp}")
manifest=$(realpath gate/frozen.sha256)
(cd "$base"; sha256sum --quiet -c "$manifest")
python3 packet/audit.py "$base" | cmp - packet/audit.log
echo "PASS QQ45 blind answers, scores and error counts"

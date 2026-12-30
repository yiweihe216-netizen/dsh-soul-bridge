set -eu
sha256sum --quiet -c trial/{LOCK,BUILD,TARBALL}
out=$(mktemp -d)
tar -xzf dsh-soul-bridge-5.0.0-qq.44.tgz -C "$out"
python3 trial/make.py >"$out/frozen"
cmp "$out/frozen" trial/frozen.jsonl
python3 trial/archive-breakdown.py >"$out/previous"
cmp "$out/previous" trial/breakdown.log
for spec in dev:dev:trial reg42:holdout:answers reg43:holdout:chain test:holdout:trial; do
 tag=${spec%%:*}; extra=${spec#*:}
 bash trial/eval.sh "$out" "${extra%%:*}" "$out/$tag" "${extra#*:}"
 cmp "$out/$tag.blind.jsonl" "trial/$tag.blind.jsonl"
 cmp "$out/$tag.scores" "trial/$tag.scores"
 cat "$out/$tag.log"
done
python3 trial/decision.py
node --test --test-concurrency=2 trial.test.mjs chain.test.mjs
echo "Temporary results $out"

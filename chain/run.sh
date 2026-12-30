set -eu
sha256sum --quiet -c chain/LOCK trial/LOCK
grep "  chain/" chain/BUILD | sha256sum --quiet -c -
out=$(mktemp -d)
cp -r trial/qq43/package "$out/"
python3 chain/generate.py >"$out/frozen"
cmp "$out/frozen" chain/frozen.jsonl
python3 answers/diagnose.py >"$out/previous"
cmp "$out/previous" chain/previous.log
for split in dev holdout; do
 bash chain/eval.sh "$out" "$split" "$out/$split"
 cmp "$out/$split.blind.jsonl" "chain/$split.blind.jsonl"
 cmp "$out/$split.scores" "chain/$split.scores"
 cat "$out/$split.log"
done
node chain/legacy.mjs "$out" holdout "$out/legacy"
python3 answers/score.py holdout "$out/legacy" >"$out/legacy.scores"
cmp "$out/legacy.scores" chain/legacy.scores
python3 chain/legacy.py
node chain/check-stage.mjs
node --test chain.test.mjs
echo "Temporary results $out"

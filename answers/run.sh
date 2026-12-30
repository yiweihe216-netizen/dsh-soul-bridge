set -eu
sha256sum --quiet -c answers/{LOCK,GRADING} kernel/FINAL
out=$(mktemp -d)
python3 answers/generate.py >"$out/questions"
cmp "$out/questions" answers/frozen.jsonl
tar -xzf dsh-soul-bridge-5.0.0-qq.42.tgz -C "$out"
for arm in dev holdout replay; do
 base=answers/qq41
 split=holdout
 if [ "$arm" = dev ]; then split=dev; fi
 if [ "$arm" = replay ]; then base="$out"; fi
 p="$out/$arm"
 node answers/run.mjs "$base" "$split" "$p"
 python3 answers/score.py "$split" "$p" >"$p.scores"
 cmp "$p.blind.jsonl" "answers/$arm.blind.jsonl"
 cmp "$p.scores" "answers/$arm.scores"
 python3 answers/report.py "$p"
done
python3 answers/diagnose.py
node answers/dense.mjs answers/qq41
node answers/dense.mjs "$out"
echo "Temporary results $out"

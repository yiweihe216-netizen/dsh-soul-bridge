set -eu
d=../evidence39
sha256sum --quiet -c study/{FROZEN,LOCK,FINAL}
node study/train.mjs "$d/squad.json" >"$d/weights40.json"
cmp "$d/weights40.json" study/weights.json
for s in calibration validation; do
 node evidence/squad.mjs "$d/squad.json" "$s" >"$d/$s-40.jsonl"
 python3 study/curve.py "$d/$s-40.jsonl"
done
python3 study/check.py "$d"
mkdir -p ../replay40core
tar -xzf dsh-soul-bridge-5.0.0-qq.40.tgz -C ../replay40core
node study/history.mjs ../v39 >study/h39.jsonl
node study/history.mjs ../replay40core >study/h40.jsonl
node evidence/zh.mjs ../v39 "$d/xquad.zh.json" >study/old.json
node study/timed.mjs ../replay40core "$d/xquad.zh.json" >study/timed.json 2>study/zh-retries.log
node study/retry.mjs ../replay40core ../lme38/s.json holdout >study/final.jsonl 2>study/final-retries.log
python3 study/compare.py
python3 study/report.py strict

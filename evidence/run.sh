set -eu
d=../evidence39
s=../lme38/s.json
sha256sum -c --quiet evidence/{DESIGN,FROZEN,LOCK,IMPLEMENTATION}
python3 evidence/audit.py "$s" >evidence/audit.jsonl 2>evidence/audit.log
for split in calibration validation; do
 node evidence/squad.mjs "$d/squad.json" "$split" >"evidence/$split.jsonl"
done
python3 evidence/calibrate.py evidence/calibration.jsonl >evidence/grid.log
python3 evidence/calibrate.py evidence/validation.jsonl frozen >evidence/validation.log
for v in 37 38 39; do
 base=../v$v
 if [ "$v" = 39 ]; then base=.; fi
 node evidence/strict.mjs "$base" "$s" holdout >evidence/$v.jsonl
 if [ "$v" != 37 ]; then node evidence/zh.mjs "$base" "$d/xquad.zh.json" >evidence/zh$v.json; fi
done
python3 evidence/report.py "$d" >evidence/summary.log
mkdir -p "$d/installed"
tar -xzf dsh-soul-bridge-5.0.0-qq.39.tgz -C "$d/installed"
node evidence/strict.mjs "$d/installed" "$s" holdout >"$d/strict-re.jsonl"
node evidence/zh.mjs "$d/installed" "$d/xquad.zh.json" >"$d/zh-re.json"
python3 evidence/replay.py "$d" >evidence/replay.log

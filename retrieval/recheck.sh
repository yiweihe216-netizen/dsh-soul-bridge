#!/bin/sh
set -eu
# Launch from extracted QQ.38 root. Requires only local public benchmark input.
input=$(realpath "$1")
old=$(realpath "$2")
out=$(realpath -m "$3")
mkdir "$out"
sha256sum -c retrieval/LOCK
tar -xzf dsh-soul-bridge-5.0.0-qq.38.tgz -C "$out"
node retrieval/isolate.mjs . strict >"$out/scope.jsonl"
for split in dev holdout; do
 node retrieval/bench.mjs "$out" "$input" "$split" >"$out/$split-replay.jsonl"
 node retrieval/bench.mjs "$old" "$input" "$split" >"$out/old-$split.jsonl"
done
python3 retrieval/compare.py "$out"
python3 retrieval/report.py "$out"/*-replay.jsonl "$out"/old-*.jsonl

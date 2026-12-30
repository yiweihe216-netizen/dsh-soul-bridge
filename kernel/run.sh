set -eu
sha256sum --quiet -c kernel/{LOCK,FINAL}
node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs
node verify-core.mjs
node kernel/limits.mjs
node kernel/process.mjs
out=$(mktemp -d)
tar -xzf dsh-soul-bridge-5.0.0-qq.46.tgz -C "$out"
python3 kernel/run.py kernel/baseline >"$out/control.jsonl"
python3 kernel/run.py "$out" >"$out/release.jsonl"
python3 kernel/summary.py "$out/control.jsonl" "$out/release.jsonl"
echo "Temporary results $out"

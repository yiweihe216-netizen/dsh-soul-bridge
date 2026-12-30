set -eu
sha256sum --quiet -c learning/LOCK
bash cycle/check.sh >/dev/null
node learning/scope.mjs
f=$(mktemp)
trap 'rm -f "$f"' EXIT
node learning/test.mjs >"$f"
head -1 "$f" | cmp - learning/first.log
cmp "$f" learning/result.log
sed -n '2p' "$f" | python3 learning/verify.py

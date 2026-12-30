set -euo pipefail
sha256sum --quiet -c g9/LOCK
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
mkdir -p "$t/node_modules/dsh-soul-bridge"
tar -xzf *qq.46.g9.1.tgz -C "$t/node_modules/dsh-soul-bridge" --strip-components=1
cp g9/{test.mjs,blind.json,review.json,holdout.json} "$t/"
run(){ (cd "$t"; HOME="$t" TMPDIR="$t" DSH_HOME="$t" node test.mjs "$1"); }
if [ "$#" = 0 ];then
 mode=control
 python3 g9/cross.py
 run crash && exit 1 || test "$?" = 73
 run recover
 mkdir "$t/fresh"
 cp "$t"/*.json "$t/test.mjs" "$t/fresh/"
 t="$t/fresh"
 trap 'rm -rf "${t%/fresh}"' EXIT
 run control >"$t/out"
else
 mode=model
 run model <"$1" >"$t/out"
fi
cat "$t/out"
python3 g9/grade.py "$mode" <"$t/out"

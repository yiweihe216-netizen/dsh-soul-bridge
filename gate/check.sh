set -eu
sha256sum --quiet -c packet/{BUILD,TARBALL}
tmp=$(mktemp -d)
tar -xzf *qq.46.tgz -C "$tmp"
mkdir "$tmp/gate"
mkdir "$tmp/kernel"; cp -r kernel/baseline "$tmp/kernel/"
cp gate/mock.mjs "$tmp/gate/"
cp gate.test.mjs archive.test.mjs "$tmp/"
(cd "$tmp"; node --test --test-concurrency=1 gate.test.mjs archive.test.mjs)
node experiment/local-start.mjs .
node chain/check-stage.mjs
node verify-core.mjs

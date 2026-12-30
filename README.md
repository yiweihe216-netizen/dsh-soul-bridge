# DSH Soul Bridge 5.0.0-qq.19

QQ-specific compatibility preview. This branch preserves the standalone QQ adapter and DSH plugin package rather than merging it into the general-purpose main branch.

- [Read first / setup and rollback](先读我.md)
- [QQ.19 acceptance report](交付验收.md)
- [Plugin source and documentation](package/)
- [Installable plugin tarball](dsh-soul-bridge-5.0.0-qq.19.tgz)
- [Integrity manifest](SHA256SUMS)

## Verification

The original supplied archive was checksum-verified, and all 96 offline tests passed again on Node.js 24.24.0. Run:

```sh
sha256sum -c SHA256SUMS --quiet
node --test package/tests/*.mjs *.test.mjs
```

This is an offline-tested research preview, **not a confirmed production QQ upgrade**. The release reports simulated OneBot and synthetic migration checks; real QQ, real model effectiveness, and current Windows have not been validated. Follow the isolated staging and rollback instructions before deployment. Never copy private profiles, memory databases, tokens, or live account configuration into this repository.

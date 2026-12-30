# DSH Soul Bridge 5.0.0-qq.40 — research preview
QQ-specific memory and persona isolation research candidate, not a production upgrade. Main branch and deployed QQ host are unchanged.

- Source: `package/`; exact installable module: `dsh-soul-bridge-5.0.0-qq.40.tgz`.
- Read [先读我.md](先读我.md) and [QQ.40 evaluation](study/复验报告.md) before testing. Do not replace a running QQ bridge or a shared database.
- Node 24 offline regression locally verified: 138/138; original installable package's 65 files match extracted source.
- The Chinese XQuAD proxy Top-5 result is 741/767, versus 735/767 for QQ.39 and 743/767 for a simple bigram baseline. Independent English answerability precision 57.55% remains below the 75% target; automatic quotation and persona writing therefore remain disabled. Manual review is required. No real QQ/model/Windows deployment has been validated.
- Public export includes code, tests, synthetic examples, experiment protocols, and aggregate evaluation reports; excludes detailed per-question output, historical logs, external dataset contents, credentials, user data, and homes/paths from logs. The full private reproducibility archive remains with the owner. Some report links to full archive logs are intentionally omitted here. External datasets must be retrieved under their original licenses from the sources cited inside the reports; do not infer permission to redistribute them from this MIT software license.
- Offline checks: `sha256sum -c SHA256SUMS`, then `node --test package/tests/*.mjs *.test.mjs`. Use a fresh temporary profile and cloned database only.
- Original full ZIP SHA-256: 9a2a72bd2e6fc1043cf46192454592873c1fa35b1cae58e8c90eba363d81af45. This public export has a separate manifest.

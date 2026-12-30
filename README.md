# G3 受控任务与文件交付 · bash jobs/check.sh · 先读 HANDOFF.md

# G2 离线机制 · bash learning/check.sh · 三类中两类通过，见 EXPERIMENTS.md

# G1 自主成长离线试验 · 先读 HANDOFF.md，运行 bash cycle/check.sh

# DSH Soul Bridge 5.0.0-qq.46 · 离线安全预览

[授权契约、失效边界和回退](gate/部署前验收.md) · [安装说明](先读我.md) · [MIT](package/LICENSE)

本版关闭普通命令和工具的历史出口，移除共享服务的 store 属性。仅显式可信本地适配器可发起人工复核。真实宿主尚未验收，不可直接上线。历史文档中旧命令已失效。

使用 Linux、Node 24、Python 3、bash、patch、tar 和 sha256sum，在隔离目录运行以下命令，无需 npm 或联网。

    bash jobs/check.sh
    bash gate/check.sh
    bash gate/migrate.sh
    node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs
    bash packet/run.sh
    node kernel/limits.mjs
    node kernel/process.mjs

本公开预览只保留必要模块锁；完整包及全量文件校验清单保留在私人归档。

packet/run.sh 从 tgz 运行四组冻结输入，在临时目录生成逐题结果并校验。需要保留时先创建空目录并作为唯一参数传入。公开版去掉重复逐题记录，旧版本的独立评测与历史脚本需对应版本的完整包。gate/ 中为当前复验记录，其他历史文件仅供对照。

# G11 · 隔离候选评测

独立提案者先只读 DSH-G11-issue.json，首答封存后再打开 ZIP。根目录 tgz 是未改动 G10。可安装候选位于 g11/candidate/，版本 5.0.0-qq.46.g11.1。两者均含源码和 LICENSE。不要覆盖在用插件。Linux、Node 24、Python 3.12、GNU tar、bash、sha256sum。使用干净的非生产账号和临时目录，确认交付包哈希后运行。

    bash g11/check.sh first.json
    bash g11/check.sh
    bash g11/verify.sh

首条命令一次读取一份最多 256 字节的模型 JSON。状态 0 表示可提交人工审查，2 表示未过行为门，3 表示输入或运行失败。无安装、发布或写回动作。第二条仅为工程控制。第三条核对两包文件范围并对候选实际运行命令断言与核心测试。完整版另含以下检查。

    sha256sum --quiet -c SHA256SUMS
    bash g11/probe.sh
    bash g10/compare.sh
    bash g11/accept.sh
    bash g10/legacy.sh

## 复现与设计
G10 旧撤回案例保持冻结，只重放，不允许候选更改撤回逻辑。新缺陷在合成 Store 的两个 revision 上，使用实际注册的 evolve diff 和 soul evolve diff 入口。固定宿主 llm.stream 禁止模型调用。原始输出片段见 g11/finding.log。既有 evolve 也把 diffTrees.hunks 保存到证据库。

候选只有枚举，run.py 在独立临时副本选取固定模板，唯一允许的行为改动位于 src/tree.js 的 diffTrees 行采样循环。安装候选额外变更版本标识。原始材料、审批、安全规则、预算及部署不在变更范围内。每次调用最多两轮各 10 秒及一次 5 秒复核，可信调用方控制总提交次数。模型不能提交命令、测试、路径、任意源码或分数。固定 Node 测试依赖受信包与本地系统环境，临时目录不提供任意代码沙箱。不要运行来历不明的 ZIP。

验证复用 validation.compareTrials，两个独立命令检查和全部条件共同决定资格。既有 gate 主要处理 harness 条目，watch 试用会影响实际流量，均未用于写入或试运行生产。工程控制保存在 evidence.jsonl，受限候选由 Codex 在知晓规则条件下设计，真实 Dot 首答另行记录。没有在线自我修改。失败或回退只需丢弃临时副本，保留原 G10。行数限制按文件执行，极小容量不保证展示双向样本，其他输出层仍有各自的长度上限。

安装复验脚本在独立副本更新测试脚本的版本定位与构建摘要，既有断言不变。第一次 staging 缺 original.json，修正后重跑。37 项清单的错误包拒绝不能替代真桥。当前无可用 DSH 可执行程序或已核实独立 QQ Bridge。待在合法脱敏副本逐文件匹配后，离线验证插件注册、roles/flush、真实命令路由、预设与群私隔离、停机回退。无真实用户资料、付费或生产连接。

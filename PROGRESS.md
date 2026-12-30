# G1 源码与验收审计
Linux Node 24.24.0。恢复隔离工作区并逐个验证三版完整包 SHA256SUMS。ZIP SHA256 如下。
- QQ.44 d808b9388b5b80f14672f6182cdf5e7d7c5ab1cff4be2cfd37d3390af0792cda
- QQ.45 7c3b005dc908300694a992b77eec9c4348dfcc88eeac359643c4299c06e6b5e3
- QQ.46 97b3937542fc8818795a0ac489c8faaafa63ce65afcd32c50244765c184a7259

协调者预审报告 GitHub c91c4e1 至 3549a1b 前进两次，本轮未联网核对远端。本地 package 差异仅 index.js、package.json、src/bridge.js。45 增人工包，46 关闭命令正文与共享 store、增加本地授权。Node >=24，DSH >=0.3.0-rc.3 且 <0.4.0-0。原桥只有 original.json 校验契约，37项及错误包拒绝通过。47 三项显示失败，未合并。

|目标|现有证据|缺口|
|---|---|---|
|人格与用户理解|src/persona.js:116 对 preset 返回空，roles.js 具备角色版本 CAS 和事件|QQ 提示接入、兴趣、情绪衰减和长期真实行为尚待验证|
|经历修正|growth.js:13 排除非 main，32 起两类固定复盘，81 接受人工0/1|G1 单独验证方法，未形成开放观点|
|目标与执行|index.js 周期 lab.tick 做复盘，evolve.js 有配对预算|G1 有持久步骤，无通用规划或自动后台|
|学习|vault.js 绝对目录绑定与 Markdown 操作|无平台授权采集、多源语义核验或真实写库|
|受控改进|evolve.js 预算和探针|本轮只借鉴配对门槛，未开启模型编辑与自部署|
|安全|gate/check.sh 和 migrate.sh 重跑|旧 store 扩展风险、真实签发和显示仍阻断|

## G2 机制试验
已复现 G1 仅改显示名后可见事件 1→0。learning/engine.mjs 使用独立 SQLite 表，按账号、目录、会话、预设、可信宿主实例及核心资料分区。显示名、更新时间和修订号不参与身份摘要。双来源同值生成候选任务，JSON 提案只能确认版本和值。提案与探针各消耗一步，单范围共12步。结果见 learning/report.log。QQ.46 回归155/155、核心15/15。未动 QQ.47。

## G3
jobs/pool.py 新增隔离 SQLite 执行器。Node QQ.46 roleStorage 写角色，Python 连接同一临时库。结构化 mock 根据输入存在的字段提出任务类型，可信宿主分配角色。名单仅有库存差异、跨源证据和依赖阻塞三项。提案无路径、权重、授权或评分字段。运行器写实际 JSON。历史目录不变。主测试155/155，核心15/15。

# DSH Soul Bridge · G4 本地集成候选 5.0.0-qq.46.g4.1

仅用于隔离验收。Node 24、bash、tar、sha256sum。无需 npm、Python 或账号即可执行以下核心验收。

    node verify-core.mjs
    bash integration/check.sh > replay.json
    cmp replay.json integration/results.json

脚本从本版 tgz 临时安装到 node_modules，以包名加载真实入口，模拟宿主。公开包只保留必要校验、MIT 源码、安装包和本轮复现实验。完整包可另行运行 python3 -B integration/compare.py、bash jobs/check.sh、bash gate/check.sh 和 node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs。安装包 SHA256 见 integration/LOCK。

## 接入契约
普通 apply 不启用。仅受信启动器可调用 applyTasks(ctx, config, host)，示例见 integration/run.mjs。服务 roles 与 flush 保留，未注册成长工具。宿主持有 mount(port) 并返回卸载函数，须隔离于模型、聊天、日志和普通插件。current 每次实时鉴权，返回本地 grant audit-local、principal、incarnation、cwd、preset、chatKey、until 毫秒时限。必须由宿主验证身份并在角色重建、撤权或环境变化时轮换 incarnation，未知身份拒绝。使用原角色表 revision，普通资料修改也会隔离旧任务。角色未注册时拒绝。

port 仅接受操作和标识两个参数。queue、cancel、tick、read、learn 由本机受信调度器显式调用。source(id) 返回已授权的小批次 version 与 rows，每行依次为命题、来源、yes/no、原始出处。原始出处需由宿主核实。receipt(id) 仅由独立验收方提供，包含唯一 ref、duplicate-origin 失败归因和绑定任务、来源版本与输出的摘要，具体算法见 judge.mjs。无网络、文件路径或任意代码操作。仅本地命题分类可读，结果未写入人格。撤回验收凭据会在下一次使用时降级。请勿把模拟签发器用于真实鉴权。

全库最多32个任务、24次计费执行，无付费调用。每任务最多128行、排队30秒。250/500ms 仅为协作式检查，无法抢占阻塞宿主，回滚未提交的计费也会撤销。不限制宿主自身调用频率。无常驻循环。可信宿主负责限制调度、撤销和停止。异常默认拒绝。数据库版本及授权值由宿主维护，摘要不能防御恶意宿主。同一进程、数据库权限或旧快照不属于隔离边界。

## 实验与局限
两个转载误判触发临时来源归并策略。独立 Node 子进程收到打乱顺序的任务与分类，不接收实验组别；以冻结答案核对。训练角色6/6，未训练角色4/6，撤回后4/6。验证了预编写策略在固定反例上的效果。样本少且同源，未证明模型学习或跨任务泛化。三组共享合成数据，角色差异通过模拟宿主隔离。仅将 G3 claims 核心逻辑移入 Node，未迁移整个 Python 调度器。无真实 DSH、QQ、模型、Windows 或生产验收。原桥37项仅检查清单与错包拒绝。首次旧端口测试发现关闭后数据库异常，已修复。

升级前停服务并冷备完整程序、配置及 SQLite 附属文件，只在隔离克隆试验。停止并恢复配套 QQ.46 冷备即可回退，不混用新旧库。严禁连接真实账号测试。

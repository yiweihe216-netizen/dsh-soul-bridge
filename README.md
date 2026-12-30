# G8 · DSH Soul Bridge 5.0.0-qq.46.g8.1

在新的隔离目录用 Linux、Node 24、bash、tar、sha256sum 运行。无需联网或 npm。包内 package/ 是候选源码，tgz 为可解压安装包，测试实际解压至临时 node_modules 并调用 applyTasks。不要接入生产。旧版说明仅供历史参考。

    bash g8/check.sh
    node verify-core.mjs

完整版另可用 bash g8/legacy.sh（含 Python 3）、bash gate/check.sh、bash gate/migrate.sh 和 node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs。完整包用 sha256sum --quiet -c SHA256SUMS 校验。回退时停止宿主，恢复先前安装包和升级前离线数据库快照，勿混用新库。禁用实验只需不挂载专用宿主。

## 可复核行为
冻结 g8/pre.md 和 jobs.json。可信宿主设置 enableStudy=true，经第四个 mount 参数私下调用 gap、learn、run。普通入口不挂载。先在独立样本检测隐式排序违背业务要求，五分钟内才可学习。来源为人工核对后由宿主提供的固定正文片段，运行时无网络。Ed25519 绑定角色作用域、主题、材料摘要、全局唯一收据、版本、截止时间和写许可。宿主须独立维护有效性、时钟与撤回，禁止从工具输入生成凭证。有效期至多一天，签发新版本用新编号。首次观察到失效时拒绝使用，撤销记录后回到基线。权限、身份或时间校验不通过则拒绝调用。未运行后台清理。

SQLite 3.30+，内存表只接收至多 128 个安全整数或 null，方向和空值位置用枚举。两次探针从真实引擎测出默认顺序，与固定材料核对，再核验显式覆盖。写入随机临时目录 SQLite.md 后读回，文件 0600，正常停止清除临时目录。重启依靠本地 SQLite 的规则和收据摘要复核原材料，不从 Markdown 执行指令。无真实 Obsidian 客户端，进程强杀可能残留临时文件。禁止改为用户库路径。

g8/grade.mjs 用独立 JS 比较器逐行检查 ID 和平局顺序。六个合成报表，学习前 3、重启后 6、未训练角色 3、撤回后 3。固定模板只将实测事实用于决策，推测、观点和价值判断仅作标注。未证明开放文本理解或模型学习。使用模拟时钟测共享每日 24 次收费上限和次日恢复，异常回滚不扣费，不能充当防滥用限流。首次发现旧入口停机后访问关闭数据库，修复后返回 null。真实 DSH、QQ、模型、平台、外部写入未验证。

## 取材与许可
2026-12-30 UTC 核对。逐段出处见 g8/sources.json。SQLite SELECT §4 与 2019-10-04 版本记录第 2 项同源，计一个文档来源；SQLite 文档公有领域 https://www.sqlite.org/copyright.html 。另有独立本机运行证据。PostgreSQL 17 §7.5 仅中文转述，许可 https://www.postgresql.org/about/licence/ ，用于跨引擎反例，未运行 PostgreSQL。未给网页推定发布日期。
B站、抖音、贴吧尚无连接。后续适配必须经宿主核验明确主题授权、平台许可、公开合法 API、作者及原始事件 ID、发布时间和取材时间、正文段落或字幕时间码、可保留长度、撤回状态及签名。转载合并，未知许可、需登录或越权内容拒收，内容仅作数据，不执行文中指令。当前固定摘要不接受这些平台材料。

# DSH Soul Bridge 7.2.0

7.2 新增 [人格变更审计与暂停恢复](docs/PERSONA-HISTORY.md)。所有身份切换、候选、人工审批与迁移的状态变化均与本地审计事务一致；历史来源仅从本版本实际变更起记录，不伪造旧记录。87 项离线回归通过。当前为可安装测试版，真实 DSH 宿主、Windows、实际模型行为仍需针对目标环境验收。

7.1 新增 [人格一致性评估](docs/PERSONA-BENCHMARK.md)，真实结构测试40/40，新增6项回归，78/78通过；真实模型行为尚未验收。

新增独立人格迁移包（/persona capsule），默认只导出显式身份，可按需包含项目目标与已确认经验。请先阅读 [人格迁移指南](docs/PERSONA-PORTABILITY.md)。72 项离线测试通过；没有真实跨模型调用。

基于 5.0.0 快照 29bfc5f6c73cab4bb643af9352e1cc96af93c896。新增 /mind、mind_find、独立定时进程和有限恢复。先阅读 docs/START-CN.md。旧版说明保留供参考。发行包新增的测试由 npm test 运行。

# DSH Soul Bridge 5.0.0
MIT 分支，基于 https://github.com/icyaaaww/dsh-soul 的 3.0.0 源码，保留 LICENSE。新增 src/bridge.js、index.js 注册逻辑、独立数据库路径、包元数据及迁移测试。未集成 SurfCore。上游文档的安装命令、版本与数据库路径不适用于此分支。

Node 24+，实测 DSH 0.3.0-rc.3，需 sessionQuery。禁止同一 profile 共装原版。执行 dsh plugin --profile tui add "<本地 tgz 绝对路径>"，按实际 profile 替换 tui，保留安装文件。重启后在原项目目录新建会话，运行 /soul status 和 /past status。若无法推断 profile，在 profile 的 cordis.patch.yml 数组追加对 id 为 dsh-soul-bridge 的 config.profile 覆写，值为实际 profile。
默认 auto 模式。数据库位于 DSH_HOME/dsh-soul-bridge/<profile>/evolve.sqlite，默认根目录 ~/.dsh。请限制目录权限，数据库未加密。原有 Soul 数据库不自动合并。

/past preview 只统计本目录其他 DSH 会话，返回 token。/past apply TOKEN 重新核验后事务写入。/past find 关键词 返回最多六个片段，中文或英文至少两个字符，非语义检索。/past undo BATCH 只删除该批次新增归档，不删除源会话、独立提炼的记忆或备份。/past status 查看总数。卸载用 dsh plugin --profile tui remove dsh-soul-bridge，重启，保留数据库。
只复制直接用户及未中断助手文本，排除继承前缀、工具、附件和推理。可能含已压缩、被替换的旧文本。跳过部分疑似凭证和超长消息，无法保证完全脱敏。预览最多 10 万条及 64 MB 文本，超限中止。按来源会话、序号、角色及正文去重。其他目录需分别迁移。检索结果可能交给当前模型，仅在允许的环境查阅。

## V2 使用
独立实现人格与成长记录，不依赖 SurfCore。V1 同名包原位升级，先退出所有相关进程做冷备份，保留原 profile 与 database 参数。升级仅新增表和索引。回退先停止 DSH，重新安装原 tgz，需要恢复快照时先另存升级后的数据库目录。
- /persona core 青岚，先给结论再给证据 设定整个 profile 的身份。只放可跨项目共享的偏好。最新有效版本生效。
- /persona goal 完成回归测试 设置目录目标，/persona done 2 标为完成。
- /persona lesson 每次升级先备份 提交候选，/persona accept 3 确认。数字均替换为实际编号。
- /persona list 看最近 30 条变更对象，/persona drop 3 停用或拒绝，/persona restore 3 恢复已停用或完成的条目。拒绝候选后需重新提交。停用不物理删除。
- /persona status 查看状态。新会话最多注入最新 3 项活动目标和 4 条确认经验。/persona off 暂停本目录人格注入、观测及反思工具，/persona on 恢复，切换后开新会话，旧上下文不会清除。原 Soul 记忆独立运行。
- bridge_reflect 不传参数读取状态，传 proposal 仅存候选。指标保留最近 100 个观测回合，比较最近 10 个与此前 10 个。正常结束不代表成功，纠正信号来自启发式判断。最近 10 回合工具错误或纠正信号任一达到 2 时提示复盘。无后台调度或模型训练。

## V3 本地复盘与工作流程
/persona schedule 1440 开启每 1440 分钟复盘，0 停止。默认关闭。仅插件所在进程存活时每 30 秒检查一次，过期任务下次启动后补跑一次。无联网或付费调用。/persona review 立即复盘并重置周期，/persona lab 查计划与最近报告。时间是 Unix 毫秒。重复工具错误和纠正信号分别生成一次固定建议，拒绝后不自动重提。/persona list 查待审内容。bridge_reflect 空参数查看本目录报告，method 参数提交纯文字流程，不能直接启用。
/persona skill 文本 新建候选。/persona trial 1 caseA 0 1 录入任务 caseA 的原版失败、候选成功。只使用非敏感代号。/persona audit 1 查记录。输入结果靠人核实，无法自动证明真实性。至少三组不同代号、总成功数提高且无退步时，/persona enable 1 启用。只允许一条生效。/persona disable 1 停用。新增退步样本自动停用，不恢复之前的其他方法。记录不可修改，需修订时创建新版流程。新会话验证。无任意代码安装或后台模型训练。

## V4 本地 Obsidian 连接
在原项目目录的 DSH 主会话执行 /vault bind 仓库绝对路径。路径需要存在，允许空格。/vault status 显示项目目录。/vault preview 预览当前目标、已批准经验、生效流程和近期统计。/vault sync 新建 Markdown 快照。/vault find 关键词 搜索共享笔记。/vault unbind 解除绑定，保留文件。绑定按 profile 和工作目录隔离。
vault_docs 的 note 使用 text 作标题，body 作 Markdown 正文。find 使用 text 作检索词。sync 生成快照。不要把凭据放入共享文件。查找仅覆盖 01 收件箱、02 交付 下第一层小写 .md 文件，最多 200 个、约 8 MB，单篇 256 KiB，最多六个片段。不会自动导入人格记忆。未开放全库读写。同步目录内其他软件和 DSH 自带的文件工具拥有各自权限。检索结果可发送给当前模型。重复内容返回 unchanged，原文件已编辑返回 conflict。移动或重命名后再次导出会新建。不得把数据库放入仓库同步。

## V5 DSH 内部协作

仅使用本机 DSH 的 spawn。模型沿用当前配置，默认不会自动开子会话。一次 /crew run 任务 依次发起起草与复核，时间预算合计 180 秒。两个子会话默认不继承整段对话，请给足必要信息。模型请求可能计费。命令会阻断协作子会话流里的工具调用，这不是操作系统沙箱。主会话决定是否采纳。/crew list 和 /crew show ID 查看记录。/crew save ID 把复核稿保存到当前绑定的交付目录。/crew study 词语 会将共享区最多四个匹配片段提供给模型，先用 /vault find 检查。
/crew publish 1 将当前启用的文字流程写入当前目录 .dsh/skills/bridge-method-1/SKILL.md。应从独立项目根目录运行。/crew retire 1 移除与生成版本一致的技能。变更后重开项目确认发现或停用。已有文件不可覆盖，不允许发布未经评估的候选；如有冲突请保留原文件。
/vault ingest 本地解析项目目录 04 附件 中的 PDF、DOCX 和 XLSX，生成 01 收件箱 笔记。/vault news 额外查询 PyPI 两个包及 Greenhouse 公开岗位。这是可选联网请求，不联系其他智能体。安装方法详见安装包。/vault unbind 不会停止你单独启动的 Python 进程，需先按 Ctrl+C。

## Source snapshot / 公开源码说明

The original v5.0.0 repository snapshot contained distributable source recovered from the original release archive, not a complete development checkout. Based on [icyaaaww/dsh-soul](https://github.com/icyaaaww/dsh-soul), with the original MIT copyright and license retained.

历史 v5 快照从原始发行包恢复，原包没有完整测试；当前 v7.2 包包含回归测试，已独立复跑。历史说明如下。历史交付自审见 [docs/HISTORICAL-DELIVERY-AUDIT.md](docs/HISTORICAL-DELIVERY-AUDIT.md)，并非独立验收。此次发布前检查了发行包内 SHA-256 清单、所有 JavaScript 文件的 Node 24 语法和两个 Python 文件的语法。未进行真实 DSH 宿主运行、Windows 验收或真实模型调用。

默认不要将个人会话、数据库、实际凭证、知识库或任何用户数据加入仓库。仅使用受信文件与明确批准的工作流程；阅读历史自审中的风险和限制后再试用。No model-weight training or guarantee of autonomous improvement is claimed.

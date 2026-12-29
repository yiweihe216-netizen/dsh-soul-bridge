# DSH Soul Bridge 5.0.0-qq.7 (QQ companion preview)

此分支是 Codex 研发的 QQ 专用适配版本，与主分支的通用 V7.2 独立维护。请勿直接覆盖通用版或正在运行的 QQ 服务。

- 完整说明：[先读我.md](先读我.md)
- 插件源码：[package/](package/)
- 安装包：[dsh-soul-bridge-5.0.0-qq.7.tgz](dsh-soul-bridge-5.0.0-qq.7.tgz)
- 校验清单：[SHA256SUMS](SHA256SUMS)

新增：持续兴趣与本地研究、待核问题、观点草稿复核、人工确认与撤回、版本历史及角色隔离。外部研究/适配脚本与插件安装包需按说明配套使用；仅替换 tgz 不会启用所有功能。原始 QQ Bridge 私有实现、真实聊天、记忆数据库、凭据及生产配置不随此分支发布。

复验：Node v24.24.0，`node --test *.test.mjs package/tests/*.mjs`，47/47 通过。随附原交付包的 Linux DSH RC3 最小服务 10/10 记录及模拟 OneBot 测试日志，后两项不是本轮独立实测。尚未验证真实 QQ 帐号、真实模型质量、Windows 全量部署和生产回退。本分支为候选预览，并非生产上线。

原插件 MIT 许可见 [LICENSE](LICENSE)。


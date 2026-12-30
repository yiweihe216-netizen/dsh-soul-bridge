# DSH Soul Bridge 5.0.0-qq.41 · 离线研究预览

本次为 QQ.40 基线上的重建版。请先读 [安全迁移与规模报告](kernel/复验报告.md) 和 [安装说明](先读我.md)。仅用于合成数据隔离复验。未验证生产部署。工具自动原文放行和人格写入继续关闭。

在新目录解压，使用 Linux、Node 24、Python 3、tar 和 sha256sum。无需联网或安装新依赖。

    sha256sum --quiet -c SHA256SUMS
    bash kernel/run.sh

脚本运行完整测试、核心源包比对、进程故障和规模复验，原始输出在独立临时目录。kernel/baseline 只包含 QQ.40 对照所需模块。package 为 QQ.41 模块源代码，根目录 tgz 与其逐文件比对。旧研究报告及脚本仅对应各自历史版本。公开源码版省略旧日志、逐题外部记录和完整交接资料。软件许可见 package/LICENSE，外部数据沿用各自许可，包内没有第三方评测原文。

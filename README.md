# DSH Soul Bridge 5.0.0-qq.42 · 离线研究预览

先读 [答案质量对照与失败分析](answers/复验报告.md)、[安装说明](先读我.md) 与 [索引迁移](kernel/复验报告.md)。合成数据上的确定性抽取代理，不代表真实模型回答能力。工具自动原文放行和人格写入保持关闭。

请使用 Linux、Node 24、Python 3、tar 和 sha256sum，在隔离副本复验。无需联网安装。

    sha256sum --quiet -c SHA256SUMS
    bash answers/run.sh
    bash kernel/run.sh

前一脚本重放三条件对照及高频词缺陷，后一脚本覆盖完整回归、核心源码比对、冷启动、多进程、容量测试。运行时会生成临时文件。answers/qq41 为原检索基线，kernel/baseline 为旧扫描基线，package 是本版完整模块源代码，根目录 tgz 与其逐文件比对。MIT 许可见 package/LICENSE。历史评测材料只对应原版本，外部基准原文均未打包。公开版省略旧日志、外部逐题记录及内部交接信息。仅供隔离预览。

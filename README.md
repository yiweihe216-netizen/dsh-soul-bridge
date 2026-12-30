# DSH Soul Bridge 5.0.0-qq.43 · 离线研究预览

先读 [更正链复验与旧题退步](chain/复验报告.md)、[安装说明](先读我.md) 和 [索引迁移](kernel/复验报告.md)。/past chain 仅用于限定字段的人工复核，不能代替通用检索。合成抽取程序不是生成模型。工具自动原文放行、人格写入继续关闭。

使用 Linux、Node 24、Python 3、tar 和 sha256sum，在全新隔离副本运行，无需联网安装。

    sha256sum --quiet -c SHA256SUMS
    bash chain/run.sh
    bash answers/run.sh
    bash kernel/run.sh

依次重放本轮对照、旧回答器回归、全量测试与容量测试。package 为安装模块源码，tgz 逐文件复验。许可见 package/LICENSE。chain/qq42 仅含离线对照所需旧模块与许可。旧报告仅适用各自版本。公开版省略内部交接和历史外部逐题数据，保留本轮合成证据和脚本。不含原始 QQ 桥或第三方评测原文。

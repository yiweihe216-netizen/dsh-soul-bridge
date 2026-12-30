# DSH Soul Bridge 5.0.0-qq.45 · 实验预览

[QQ.45 证据包及失败报告](packet/报告.md)　[安装及回退](先读我.md)

QQ.45 仅增加人工 /past packet 实验入口。旧集未达门槛。自动原文放行和人格写入保持关闭。合成抽取结果不能外推到真实模型。

在新目录用 Linux、Node 24、Python 3、tar 与 sha256sum 离线复验。

    sha256sum --quiet -c SHA256SUMS
    bash packet/run.sh
    bash kernel/run.sh

可选 bash trial/pressure.sh 使用 Linux taskset 和独立低优先级进程测试，包含有意制造的超时。trial/qq43 是 QQ.43 的最小基线，package 为新源码，根目录 tgz 与其逐文件核验。MIT 许可见 package/LICENSE。公开版去掉内部交接与历史外部逐题数据，不含第三方评测原文。原历史版本请按各自版本的清单验收。

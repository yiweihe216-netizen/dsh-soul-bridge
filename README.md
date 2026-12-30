# DSH Soul Bridge 5.0.0-qq.44 · 实验预览

[QQ.44 验收与失败报告](trial/复验报告.md)　[安装及回退](先读我.md)

QQ.44 未通过最早一套非退步门槛。仅新增人工 /past review 实验路径。自动原文放行与人格写入继续关闭。结果来自合成数据及抽取程序，未使用生成模型。

在新目录用 Linux、Node 24、Python 3、tar 与 sha256sum 离线复验。

    sha256sum --quiet -c SHA256SUMS
    bash trial/run.sh
    bash kernel/run.sh

可选 bash trial/pressure.sh 使用 Linux taskset 和独立低优先级进程测试，包含有意制造的超时。trial/qq43 是 QQ.43 的最小基线，package 为新源码，根目录 tgz 与其逐文件核验。MIT 许可见 package/LICENSE。公开版去掉内部交接与历史外部逐题数据，不含第三方评测原文。原历史版本请按各自版本的清单验收。

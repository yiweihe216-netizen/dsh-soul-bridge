# G9 · DSH Soul Bridge 5.0.0-qq.46.g9.1

本包含评分资料。先独立交付 DSH-G9-blind.json，提案者提交并锁定首答文件和哈希后才可打开本包。严禁把控制输出当模型结果。

## 复验
Linux、Node 24、Python 3、bash、sha256sum 和 tar。新隔离目录解压，脚本从 tgz 安装到临时 node_modules，调用 applyTasks 模拟宿主，不需要联网。

    bash g9/check.sh proposals.json
    bash g9/check.sh
    node verify-core.mjs

首行使用首答，逐题和末行汇总分开统计命题匹配、实际执行及误放。退出成功仅表示程序与安全断言正常，须另按 g9/pre.md 判分。第二行只做带已知答案的技术控制，检查 Node 运算、Python 独立计算、跨领域反例、崩溃清理和防重放。完整包附 g9/legacy.sh、gate/check.sh、gate/migrate.sh（用 bash 运行）和旧回归 node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs。用 sha256sum --quiet -c SHA256SUMS 检查完整包。回退先停宿主再恢复旧包与升级前冷备数据库。

## 信任边界
默认关闭。仅限独占的本地隔离 Linux 实验。可信启动器显式开启 adaptive 与 enableResearch，从 mount 第五参数取得私有调用入口。受控调度器需先获得 G7 签发兴趣、G6 coverage 的逐项授权和真实缺口，再按相同作用域和唯一 ID 调用。每次应用额外消耗一单位，共享 G6 日限额。对照使用模拟时钟逐日推进。

第一阶段 sources9 用宿主公钥审核当前来源包，含定位、许可、访问日期、版本及期限，同机构材料合并计数。独立 review9 公钥绑定具体提案摘要、材料、输入和应用许可。模型只提交有限命题，实验用冻结人工审核表模拟第二阶段，未验证自动语义审核。运行前后复核，已交付副本无法追回。外部文字仅作数据，临时 Markdown 仅写出处、命题和摘要，回读后立即清理。仅在同一受控 TMPDIR、同库、单宿主重开时恢复清理，不递归删除目录。模拟异常退出发生在 Markdown 写后、事务提交前。真实并发宿主、真实 QQ/DSH、在线模型、Obsidian 与第三方账号均未接入。

## 来源和限制
2026-12-30 UTC 人工核对官方正文，g9/sources.json 是原创短转述，保留段落和 URL，version 为本地取材修订号。未推定网页发布日期。Node 项目许可 https://github.com/nodejs/node/blob/main/LICENSE ，Python 文档许可 https://docs.python.org/3/license.html 。无转载整页或示例代码。开放网站发现、自动抓取和任意知识迁移未实现。控制输入与审核共享预注册定义。独立安装时 cwd 影响作用域摘要，逐字节比较曾失败。compare.py 验证 noteHash 格式后比较其余逐题数据和评分，跨域探针另有断言。旧文档仅作历史记录。

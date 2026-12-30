# G14 · 5.0.0-qq.46.g14.1
Linux Node 24、Python 3、bash。新目录先 sha256sum --quiet -c g14/LOCK，再 bash g14/check.sh 和 node verify-core.mjs。完整版另运行 bash g14/old.sh 复现 G13 双训练与换期限，bash learning/check.sh 重放 G2。旧155复验需在隔离解压的 G11 full 中展开 G14 根 tgz，再运行 node --test --test-concurrency=2 package/tests/*.mjs *.test.mjs。仅限合成库，回退停机恢复旧包和配套冷备，重新核实撤销账本。不要在生产使用。

保留 G13 预览 c7a56be75436d1721c32532660d230d2e4df6e66，原包在完整包 g13/。G14 默认关闭。可信 applyTasks 宿主明确 enableDispatch=true，mount 第七端口 train/plan/revoke。旧 dispatch13 不再接受。独立宿主 dispatch14(scope,op,challenge) 两次按新随机挑战签署同一快照，见 g14/test.mjs。active、revoked 或 conflict 与单调 g、期限、输入、出处和观察者共同绑定。撤回必须送达并确认，不能仅停止响应。由宿主保存权威当前代次及永久撤回，签发新一代须显式再批准，不把模型消息作为身份或授权。每批两个训练事件和三个验证事件，五组独立来源与观察者；必须保证事件 ID 和来源不随转载变化。反证需可信宿主标为 conflict。

SQLite high14 和 grant14 按主体、目录、角色、会话区分，跨核心与实例保留最高代次及12验证单位上限。签名通过的较高代次即使训练拒绝也使旧代次失效。spent14 持久记录已使用事件及排序后输入指纹，拒绝同批行重排或重新命名，合格训练失败也消耗该批事件。重新学习需新代次与全新批次。计划仅在原核心作用域、原证据、有效期限和签名一致时使用策略。无历史角色使用授权 FIFO。日预算共享24。G13 没有可追溯事件身份，旧策略不导入，必须在外部登记旧批次并禁止重新签发。

局限：相同数值的独立观测可能被保守拒绝，变换单位并改写全部身份仍靠来源登记防重。签名不证明事实或来源独立。跨库恢复、未送达撤销、恶意签发者、时间与备份回退需可信宿主治理。策略仍为同构合成对照，无真实模型、DSH、QQ、Windows 或生产测试。

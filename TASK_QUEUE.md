# 工作队列
G1 完成并仅接受离线机制。运行队列在 cycle/engine.mjs 的 SQLite g1 表，事件表 g1_events。状态 queued → testing → accepted 或拒绝，支持显式撤回和回退。演示结束清理临时库。
G2 待立项，优先反证与跨任务迁移，要求独立评分源和不退步比较。宿主部署、真实账号及生产均暂缓。

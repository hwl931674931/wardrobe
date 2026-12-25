# ADR-004：零网络离线回归测试与 CI 策略

- **状态**：已采纳（v0.2.0+）
- **日期**：2026-12-25

## 设计目标
- 外部贡献者克隆仓库后，无需任何微信 AppID、云开发环境或 AI API Key，即可在 10 秒内本地跑通全量测试。

## 实施方案
1. **核心业务逻辑纯函数化**：将 CPW 诊断、天气体感建议、行程配额、搜索筛选、备份导出、穿搭日历、皮肤对比度等抽离到 `miniprogram/utils/`，零 `wx` 全局对象依赖，使用 Node 内置 `node:test` 直接运行。
2. **云函数 VM 沙箱全量桩替换**：`tools/localdebug/test-*.js` 直接加载磁盘上的 `cloudfunctions/*/index.js`，通过 `vm.runInNewContext` 注入 Mock `https` 与 `wx-server-sdk`，不发起任何真实网络请求。
3. **双节点版本矩阵 CI**：GitHub Actions 在 Node 18 / 22 上自动串联执行 `npm run check:public`、`npm run lint`、`npm run doctor` 与 `npm test`。

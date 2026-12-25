# 离线单元测试编写指南 / Writing Offline Tests

本仓库所有测试均位于 `tools/localdebug/test-*.js`，使用 Node.js 18+ 内置 `node:test` 与 `node:assert/strict`，**严禁发起真实网络请求或依赖真实密钥**。

## 1. 纯逻辑模块测试（`miniprogram/utils/*.js`）
直接 `require("../../miniprogram/utils/<module>")`，针对边界值、空输入与中文业务规则编写确定性断言。

## 2. 云函数 VM 沙箱测试（`cloudfunctions/*/index.js`）
使用 `vm.runInNewContext` 加载磁盘上的真实云函数入口文件，通过自定义 `require` 注入 Mock `wx-server-sdk` 和 `https` 桩，验证：
- 缺环境变量时的 fail-fast 错误码；
- 正常分支的路由路径、请求头与返回归一化；
- 异常响应/超时时的安全降级。

## 3. 注册到统一测试入口
将新测试路径加入 `tools/run-tests.js`，本地运行：
```bash
npm run check:public
npm run doctor
npm run lint
npm test
```

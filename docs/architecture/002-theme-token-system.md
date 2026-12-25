# ADR-002：多风格皮肤主题令牌系统与 WCAG AA 门禁

- **状态**：已采纳（v0.2.0）
- **日期**：2026-12-25

## 背景
自部署开源小程序用户对视觉风格偏好差异明显（如奶油温柔风、自然森系、暗黑模式、极简画廊风）。直接硬编码十六进制色值会导致二次换肤成本极高。

## 决策
1. 在 `miniprogram/themes/` 定义 20 个标准 CSS Custom Property 令牌（`--bg-page`、`--bg-card`、`--text-primary`、`--accent`、`--tab-*` 等），内置 8 套完整皮肤：`cream`、`sage`、`obsidian`、`sakura`、`denim`、`lavender`、`caramel`、`mono`。
2. 在 `miniprogram/config/theme.js` 提供单行部署期默认配置，配套 `npm run theme:set -- <id> [--lock]` 与 `scripts/select-theme.ps1`；同时在「个人中心」提供运行时色卡切换器。
3. 引入 `miniprogram/utils/theme-contrast.js` 与 `tools/localdebug/test-theme-contrast.js`，在 CI 中自动强制每套皮肤的主文本对比度均满足 **WCAG 2.1 AA（≥ 4.5:1）**。

## 后果
- 部署者 1 条命令即可更换整套小程序皮肤，无需逐文件改 `.wxss`。
- 新增皮肤只需添加一个文件并注册到 `miniprogram/themes/index.js`，CI 自动校验令牌完整度与可读性。

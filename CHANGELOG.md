# Changelog

本文件记录所有对使用者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [v1.1.0] - 2026-12-26

基于 `v1.0.0` 真实人工点击 UAT 反馈，围绕日常体验、备份恢复、自检排障与端到端校验进行成熟度打磨。

### Fixed
- 修复穿搭灵感社区 `pages/inspiration/index.js` 中 `onShareAppMessage()` 读取 `detailPost` 导致打开帖子详情时转发未携带当前帖子标题与封面的问题（改为读取 `selectedTransferPost`）。

### Added
- **深度链接支持**：首页支持 `?scene=<id>` 直达对应穿搭场景，社区支持 `?postId=<id>` 直达指定分享详情弹窗。
- **首页实时搭配评分徽章**：在画布右上角接入 `utils/outfit-badge`（基于 `outfit-scoring` + `weather-advice`），展示实时「搭配评分 · 配色和谐度」标签，自动跟随 10 套皮肤主题变量。
- **个人中心「衣橱备份与恢复」**：在原有 JSON / CSV 导出基础上新增「从剪贴板恢复 JSON 备份（安全去重合并）」，预览新增与跳过件数并二次确认（`utils/wardrobe-backup-merge`）。
- **个人中心「系统与存储自检」弹窗**：无需看日志即可一键查看云开发连接状态、登录态、当前皮肤与 WCAG 对比度、本地分片缓存占用 KB/%、衣橱闲置/未穿统计与穿搭打卡数（`utils/profile-diagnostics`）。
- **端到端输入与上传守卫**：衣橱选图后接入 `image-guard` 前置格式/体积预检；社区发帖接入 `community-sanitizer` 控制字符清洗。
- **可复用自动化真机点击 UAT 工具**：新增 `tools/uat/run-smoke-uat.js` 与 `docs/uat-guide.md`，支持一键跑通全量 8 页真机模拟点击与零异常门禁；离线单测增至 **84 套**。

## [v1.0.0] - 2026-12-25

首个正式里程碑版本！涵盖双部署模式、10 套 WCAG AA 皮肤、全栈模块化与 81 套全离线回归测试。

### Highlights
- **双模式透明底入库正式稳定**：模式 A（对接 `wardrobe-api` `v1.0.x`）与模式 B（免服务器阿里云异步 `<60s` 纯云函数直连 `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope`）共存于 `main`，按环境变量一键切换。
- **10 套 WCAG AA 皮肤与实机预览**：补齐 `slate`（莫兰迪蓝灰）与 `matcha`（抹茶拿铁）实机截图及 10 套皮肤切换器预览，全皮肤强制通过 `npm run theme:check`（20 项 CSS Token + ≥ 4.5:1 对比度）。
- **核心页面与云客户端模块化**：进一步从 `pages/home/index.js` 与 `utils/cloud.js` 抽离 `weather-icons`、`hero-style`、`cloud-state-filter`、`cloud-record-limiter`、`cloud-log`（累计净减 600+ 行重复内联代码）。
- **81 套全离线回归测试 + `npm run verify:all` 一键门禁**：覆盖全部 11 个云函数与核心前端纯逻辑模块；新增 `ADR-007`、`docs/upgrade-v1.md`、`docs/deployment-checklist.md`、`docs/privacy-and-compliance.md`、`docs/glossary.md` 与双语 README 全量对齐。

## [v0.4.0] - 2026-12-25

### Changed
- 前端核心页面瘦身与纯逻辑复用：抽离并接入 `wardrobe-classifier`、`greeting`、`region-helper`、`feed-layout`，并将 `cpw`、`weather-advice`、`travel-packer`、`storage-quota`、`error-catalog` 正式接入对应页面与存储层（累计净删 300+ 行重复内联逻辑）。
- 修复 `sakura`（柔雾樱花）主题按钮强调色对比度，使全部 10 套皮肤在 `--accent-text` / `--accent` 按钮组合上均满足严格 WCAG AA（≥ 4.5:1）。
- 修复 `storage-quota` 在小程序运行时无 Node `Buffer` 时的 UTF-8 字节数计算兼容问题。

### Added
- 补齐 `transfer` 社区云函数全套离线测试（发布、`msgSecCheck`/`imgSecCheck` 审核、发现/热门/关注流、日去重浏览量、点赞/作者删帖/举报/跟着穿幂等）以及分片存储、引导、分享、CLI 校验测试，全仓离线测试增至 **59 套**。
- 强化 `tools/smoke-check.js`（校验 `app.json` 全部页面四件套与 11 个云函数包完整性），新增 `npm run theme:check` 门禁并接入 GitHub Actions CI。
- 新增 `cloudbaserc.json.example`、`docs/cloudbase-cli-deploy.md`、`.editorconfig`、`.eslintrc.json`、`ADR-006` 与 `docs/testing-matrix.md`。

## [v0.3.0] - 2026-12-25

### Added
- 扩展至 **10 套内置皮肤**（新增 `slate` 莫兰迪蓝灰、`matcha` 抹茶拿铁），全部通过 WCAG AA 对比度校验。
- 个人中心新增「导出衣橱备份」（去隐私 JSON / Excel 兼容 CSV），穿搭记录页新增「月度打卡与连续天数统计条」。
- 新增 19 个纯逻辑核心模块与对应离线单测（覆盖 CPW 诊断、多因子穿搭评分、衣橱缺口分析、图片上传预检、行程天气对齐、存储 LRU 配额管理等），全仓离线测试达 **45 套**（含全部 11 个云函数覆盖）。
- 新增 `npm run doctor` 自检命令与 `docs/` 架构决策记录（ADR-001～005）、排障手册、FAQ 与双模式部署指南。

## [v0.2.0] - 2026-12-25

### Added
- **免 `wardrobe-api` 阿里云直连纯云函数模式**（`WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope`）：支持 `X-DashScope-Async: enable` 异步提交、轮询、纯 JS 边界泛洪白底抠透明与转存，每步严格控制在 60s 内。
- **8 套多风格皮肤主题系统**（`cream` / `sage` / `obsidian` / `sakura` / `denim` / `lavender` / `caramel` / `mono`）：全站 8 个页面与自定义 TabBar 接入 CSS 变量，支持 `npm run theme:set -- <id>` 部署期切换及「个人中心 → 外观皮肤」实时换肤，并通过 WCAG AA 对比度单测。
- **零门槛部署工具**：`weatherNow` 新增免费免 Key 的 `open-meteo` 天气兜底；新增 `initCloudDb` 云函数一键幂等创建全部 11 个云数据库集合。
- README 新增微信小程序「饭饭ootd」扫码体验区。

## [v0.1.0] - 2026-12-24

首次公开发布。

### Added
- 微信小程序 + 微信云开发私人 AI 衣橱：透明底衣物入库、天气穿搭推荐、衣橱资产诊断、旅行穿搭与 AI 打包清单、穿搭灵感社区（内建 msgSecCheck / imgSecCheck 内容安全）。
- 中英双语 README（含 5 张核心页面界面预览截图、5 步部署指南、配套服务 wardrobe-api v0.1.x 兼容表、隐私与第三方服务说明）。
- 全部外部接口地址（WARDROBE_TRANSPARENT_BASE_URL、ARCAI_HOST、WEATHER_API_URL、GEOCODE_API_URL）均通过环境变量配置，代码无硬编码真实端点或密钥。
- **GNU AGPL-3.0 + 商业授权双许可**（LICENSE + COMMERCIAL-LICENSE.md），及 CONTRIBUTING.md、SECURITY.md、CODE_OF_CONDUCT.md、Issue / PR 模板。
- 一键测试与门禁脚本（`npm run setup` / `npm run check:public` / `npm run lint` / `npm test`）及 GitHub Actions CI（Node 18 / 22）。

[v1.1.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.1.0
[v1.0.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.0.0
[v0.4.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.4.0
[v0.3.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.3.0
[v0.2.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.2.0
[v0.1.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.1.0
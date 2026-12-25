# Changelog

本文件记录所有对使用者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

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
- 一键测试与门禁脚本（
pm run setup / 
pm run check:public / 
pm run lint / 
pm test）及 GitHub Actions CI（Node 18 / 22）。

[v0.1.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.1.0
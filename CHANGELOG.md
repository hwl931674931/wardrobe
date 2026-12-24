# Changelog

本文件记录所有对使用者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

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
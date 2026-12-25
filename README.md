# AI 衣橱（AI Wardrobe）

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue)](./LICENSE)
[![Commercial License](https://img.shields.io/badge/commercial%20license-available-green)](./COMMERCIAL-LICENSE.md)
[![CI](https://github.com/hwl931674931/wardrobe/actions/workflows/ci.yml/badge.svg)](https://github.com/hwl931674931/wardrobe/actions/workflows/ci.yml)

[简体中文](#中文说明) | [English](#english)

---

<a id="中文说明"></a>
## 中文说明

> **只要在微信云开发完成部署，你就能立刻拥有一套完全属于自己的私人 AI 衣橱管理工具。**
>
> 无需自建传统后端服务器，衣物数据、穿搭记录与行程清单全部保存在你自己的微信云开发环境中；结合配套的 **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** 服务与 AI 模型，实现透明底衣物整理、天气穿搭推荐、衣橱诊断与旅行打包全流程自动化。

> 📜 **许可说明（AGPL-3.0 + 商业授权双许可）**：本项目以 [GNU AGPL-3.0](./LICENSE) 开源，可免费用于个人与商业场景；但若修改后通过小程序或网络对外提供服务，**必须以 AGPL-3.0 公开修改后的完整源码**。不希望公开源码的商业用户可购买[商业授权](./COMMERCIAL-LICENSE.md)。

### 📱 在线体验（微信小程序：饭饭ootd）

不想先折腾部署？使用微信扫描下方小程序码，即可直接体验线上版本「**饭饭ootd**」：

<p align="left">
  <img src="./docs/screenshots/miniprogram-qrcode.png" width="180" alt="饭饭ootd 微信小程序码" />
</p>

### 📱 界面预览

| 今日穿搭 | 我的衣橱 | 旅行规划 | 穿搭灵感 | 个人中心 |
| :---: | :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/home.png" width="160" alt="今日穿搭" /> | <img src="./docs/screenshots/wardrobe.png" width="160" alt="我的衣橱" /> | <img src="./docs/screenshots/travel.png" width="160" alt="旅行规划" /> | <img src="./docs/screenshots/inspiration.png" width="160" alt="穿搭灵感" /> | <img src="./docs/screenshots/profile.png" width="160" alt="个人中心" /> |

### 🎨 10 套内置皮肤（部署期 1 行选择 + 个人中心实时切换）

内置 10 套通过 WCAG AA 对比度单测验证的完整视觉皮肤令牌（位于 `miniprogram/themes/`，自定义指南见 [docs/skin-authoring.md](./docs/skin-authoring.md)）：

| 皮肤 ID | 名称 | 风格描述 |
| :--- | :--- | :--- |
| `cream` | **法式奶油**（默认） | 温润米白 + 燕麦棕 |
| `sage` | **森系鼠尾草** | 清透灰绿 + 苔藓墨绿 |
| `obsidian` | **极简暗夜**（Dark Mode） | 深炭黑 + 香槟暖金 |
| `sakura` | **柔雾樱花** | 浅粉白 + 干枯玫瑰粉 |
| `denim` | **海盐丹宁** | 冷调浅蓝灰 + 靛青牛仔蓝 |
| `lavender` | **莫兰迪紫** | 雾感灰紫 + 奶雾白 |
| `caramel` | **焦糖拿铁** | 暖烘焦糖棕 + 奶泡杏 |
| `mono` | **极简黑白** | 高对比纯白 + 炭墨黑 |
| `slate` | **莫兰迪蓝灰** | 北欧冷调雾霾蓝灰 + 石墨深灰 |
| `matcha` | **抹茶拿铁** | 日式淡抹茶绿 + 烘焙焙茶深棕 |

- **部署期 1 条命令切换默认皮肤**（也支持 `--lock` 锁定皮肤隐藏运行时切换）：
  ```bash
  npm run theme:list           # 查看全部 10 套皮肤
  npm run theme:set -- sage    # 设为默认皮肤（自动更新 miniprogram/config/theme.js）
  npm run theme:check          # 校验全部皮肤 20 项 CSS Token 与 WCAG AA (≥ 4.5:1) 对比度
  ```
- **应用内切换**：用户也可在小程序「个人中心 → 外观皮肤」随时点击色卡切换并持久化。

| 森系鼠尾草 (`sage`) | 极简暗夜 (`obsidian`) | 柔雾樱花 (`sakura`) | 莫兰迪蓝灰 (`slate`) | 抹茶拿铁 (`matcha`) | 10 套皮肤与备份导出 |
| :---: | :---: | :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/themes/theme-sage.png" width="135" alt="森系鼠尾草" /> | <img src="./docs/screenshots/themes/theme-obsidian.png" width="135" alt="极简暗夜" /> | <img src="./docs/screenshots/themes/theme-sakura.png" width="135" alt="柔雾樱花" /> | <img src="./docs/screenshots/themes/theme-slate.png" width="135" alt="莫兰迪蓝灰" /> | <img src="./docs/screenshots/themes/theme-matcha.png" width="135" alt="抹茶拿铁" /> | <img src="./docs/screenshots/themes/profile-themes.png" width="135" alt="10 套皮肤切换器" /> |

### ✨ 为什么选择这套方案？

- **微信云开发开箱即用**：基于微信小程序原生开发 + 微信云开发（云函数 / 云数据库 / 云存储），按步骤部署云函数并填好环境变量，即可拥有独立可控的私人 AI 衣橱，所有数据归自己所有。
- **AI 透明底入库，告别杂乱衣柜**：上传任意实拍衣物照片，通过 [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) 自动完成预检、透明底抠图生成与品类/颜色/季节/气温/材质结构化识别，衣橱整齐如电商图鉴。
- **基于真实衣橱的每日穿搭**：结合定位天气、体感温度、个人身高体重与风格偏好，直接用**你自己的衣服**生成通勤、轻松、精致、运动四大场景穿搭，并支持画布自由拖拽/缩放搭配。
- **穿着闭环与衣橱资产诊断**：每次确认穿搭自动累加穿着频次（`wearCount`），自动计算单次穿着成本（CPW），内置衣橱品类占比、闲置率与性价比之星诊断。
- **旅行穿搭与 AI 打包清单**：按目的地天气规划每日旅行穿搭，一键让 AI 生成查漏补缺的行李清单。
- **穿搭灵感社区（内建合规安全）**：支持多选单品发布整套穿搭、点赞、独立收藏「跟着穿」（不污染个人单品库），集成微信文本 2.0（`msgSecCheck`）与图片安全检测（`imgSecCheck`）及删帖/举报治理。

### 🧩 两种透明底部署模式（任选其一）

本项目支持两种透明底生图模式，通过 `aiGateway` 的环境变量 `WARDROBE_TRANSPARENT_PROVIDER` 一键切换：

| 模式 | `WARDROBE_TRANSPARENT_PROVIDER` | 特点 | 适合场景 |
| :--- | :--- | :--- | :--- |
| **模式 A：配套 `wardrobe-api` 版（默认）** | `fastapi` | 独立 FastAPI 异步任务队列、配额限流与 WebP/PNG 校验（[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)） | 已有服务器/容器、追求高可控性与多通道视觉兜底 |
| **模式 B：免 `wardrobe-api` 阿里云直连版** | `aliyun-dashscope` | **无需自建任何服务器**，纯微信云函数调用阿里云异步图生图（`X-DashScope-Async: enable`），拆分 `submit → poll → auto-key 透明抠图上传 → aiClothParse` 四短步，**每步严格控制在 60s 内** | 个人零服务器快速自部署 |

- **模式 A 配套仓库**：https://github.com/hwl931674931/wardrobe-api （在 `aiGateway` 的 `WARDROBE_TRANSPARENT_BASE_URL` 指向你的服务 HTTPS 根地址，并通过 `RELAY_SIGNING_SECRET` 签名通信）。
- **模式 B 阿里云直连配置**：将 `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope`，并填写 `ALIYUN_IMAGE_BASE_URL`、`ALIYUN_TASK_BASE_URL`、`ALIYUN_API_KEY`、`ALIYUN_IMAGE_MODEL`（均通过环境变量注入，模板见 [config/ai.env.example](./config/ai.env.example)）。

```mermaid
flowchart LR
  MP["微信小程序前端\n首页 / 衣橱 / 旅行 / 灵感 / 我的"] --> CB["微信云开发\n云数据库 + 云存储"]
  MP --> CF["云函数集群\naiMatchOutfit / aiTravelPackingList\nweatherNow / transfer / wardrobeMatting_Worker"]
  CF --> GW["统一网关云函数\naiGateway"]
  GW --> API["配套服务 wardrobe-api\n透明底生图 & 衣物描述"]
  GW --> LLM["视觉 / 文本大模型\nArcAI 或任意 OpenAI 兼容服务"]
```

### 🚀 5 步在微信云开发部署你的私人 AI 衣橱

#### 第 1 步：准备小程序与云开发环境
1. 在微信公众平台注册小程序并获取你的 `AppID`（个人测试可先用测试号）。
2. 用微信开发者工具打开本项目，将 [project.config.json](./project.config.json) 中的 `"appid": "touristappid"` 替换为你的真实 `AppID`。
3. 在微信开发者工具中开通「云开发（CloudBase）」，记下你的云环境 ID（`envId`）。
4. 配置本地云环境 ID（二选一）：
   - 方式 A：在 [miniprogram/envList.js](./miniprogram/envList.js) 中填入你的 `envId`：`const envList = ['你的云环境ID'];`
   - 方式 B（PowerShell）：
     ```powershell
     $env:CLOSET_CLOUD_ENV_ID="你的云环境ID"
     .\scripts\apply-env.ps1
     ```
5. （可选）如需使用未登录态的示例展示图，可将默认图上传至你的云存储，并更新 [miniprogram/utils/data.js](./miniprogram/utils/data.js) 中的 `DEFAULT_CLOUD_IMAGE_ROOT`。

#### 第 2 步：选择透明底后端模式（二选一）
- **模式 A（对接 `wardrobe-api`）**：拉取并部署 **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)**（兼容 **`v1.0.x`**，建议 `git checkout v1.0.0`），记下 HTTPS 根地址与签名密钥 `RELAY_SIGNING_SECRET`（详见 [docs/deployment-wardrobe-api.md](./docs/deployment-wardrobe-api.md)）。
- **模式 B（免服务器阿里云直连）**：无需部署任何后端，直接按 [docs/deployment-aliyun-serverless.md](./docs/deployment-aliyun-serverless.md) 在 `aiGateway` 配置 `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope` 与阿里云异步图生图环境变量。

#### 第 3 步：上传并部署全部 11 个云函数
在微信开发者工具中，依次对 `cloudfunctions/` 下全部 **11 个云函数**右键选择「上传并部署：云端安装依赖」（也可参考 [docs/cloudbase-cli-deploy.md](./docs/cloudbase-cli-deploy.md) 使用 `cloudbaserc.json.example` 一键批量部署）：

| 云函数 | 用途 | 推荐超时时间 |
|---|---|---|
| `initCloudDb` | 一键幂等初始化全部 11 个云数据库集合 | 20s |
| `aiGateway` | 统一 AI 网关（FastAPI 中继 / 阿里云异步 `<60s` 直连 / 视觉识图） | 60s |
| `wardrobeMatting_Worker` | 衣物异步上传处理状态机（含定时触发器） | 60s |
| `aiClothParse` | 衣物结构化属性识别 | 60s |
| `aiMatchOutfit` | 结合天气、性别、温度预筛的今日穿搭推荐 | 60s |
| `aiWeatherRecommendationCheck` | 当前天气与衣橱可穿性适配检测 | 35s |
| `aiTravelPackingList` | AI 旅行打包清单生成 | 60s |
| `weatherNow` | 天气实况与预报（含云端缓存） | 15s |
| `reverseGeocode` | 定位逆地理编码 | 15s |
| `transfer` | 穿搭分享社区（发布、点赞、跟着穿、删帖、举报、内容安全） | 30s |
| `authLogin` | 微信登录鉴权（获取 OpenID） | 10s |

> **提示**：微信云函数默认超时为 3 秒，上传后请在「云开发控制台 → 云函数 → 函数配置」中按上表手动调大超时时间；同时为 `wardrobeMatting_Worker` 部署其 `config.json` 中的定时触发器。

#### 第 4 步：在云开发控制台配置环境变量
微信云开发的环境变量**按云函数隔离**，请分别在对应云函数的「环境变量」中配置（模板见 [config/ai.env.example](./config/ai.env.example)）：

| 所在云函数 | 环境变量 | 必填 | 说明 |
|---|---|---|---|
| `aiGateway` | `WARDROBE_TRANSPARENT_PROVIDER` | 建议 | `fastapi`（对接 `wardrobe-api`）或 `aliyun-dashscope`（免服务器阿里云直连） |
| `aiGateway` | `WARDROBE_TRANSPARENT_BASE_URL` | 模式 A 必填 | `wardrobe-api` 的 HTTPS 根地址（不含路径） |
| `aiGateway` | `RELAY_SIGNING_SECRET` | 模式 A 必填 | 与 `wardrobe-api` 约定的 HMAC 签名密钥 |
| `aiGateway` | `ALIYUN_IMAGE_BASE_URL` / `ALIYUN_TASK_BASE_URL` | 模式 B 必填 | 免 `wardrobe-api` 模式下阿里云异步图生图与任务查询 HTTPS 地址 |
| `aiGateway` | `ALIYUN_API_KEY` / `ALIYUN_IMAGE_MODEL` | 模式 B 必填 | 阿里云图生图 API Key 与模型名（可选 `ALIYUN_ALPHA_MODE=auto-key`） |
| `aiGateway` | `ARCAI_HOST` | **是** | 视觉/默认推理的 HTTPS OpenAI 兼容根地址（例如 `https://api.example.com/v1`） |
| `aiGateway` | `ARCAI_VISION_API_KEY` | **是** | 视觉识图模型 API Key |
| `aiGateway` | `ARCAI_VISION_MODEL` | **是** | 视觉识图模型名称 |
| `aiGateway` | `LLM_HOST` / `LLM_API_KEY` / `LLM_MODEL` | 可选 | 独立文本模型（OpenAI 兼容接口）；不配时自动回落 ArcAI 通道 |
| `aiGateway` | `AI_GATEWAY_FUNCTION_TIMEOUT_MS` | 建议 | 与控制台超时保持一致，建议 `60000` |
| `weatherNow` / `reverseGeocode` | `API_KEY`、`WEATHER_API_URL` / `GEOCODE_API_URL` | **是** | 天气与逆地理编码接口地址及密钥 |

> 部署完 `aiGateway` 后，可在云端测试中发送 `{"action": "envCheck"}` 检查配置完整性（不会暴露密钥明文）。

#### 第 5 步：创建云数据库集合
在云开发控制台「数据库」中创建以下集合：

| 集合名 | 用途 | 推荐权限 |
|---|---|---|
| `user_states` | 用户偏好、个人资料、收藏状态 | 仅创建者可读写 |
| `wardrobe_items` | 衣橱衣物单品与 AI 处理状态 | 仅创建者可读写 |
| `outfit_records` | 历史穿搭确认记录 | 仅创建者可读写 |
| `ai_recommendation_records` | AI 推荐记录缓存 | 仅创建者可读写 |
| `travel_plans` | 旅行计划与打包清单 | 仅创建者可读写 |
| `weather_cache` | 城市天气缓存 | 仅管理端/云函数可读写 |
| `transfer_posts` | 穿搭分享帖子 | 仅管理端/云函数可读写 |
| `transfer_post_favorites` | 帖子点赞记录 | 仅管理端/云函数可读写 |
| `transfer_post_views` | 帖子浏览去重记录 | 仅管理端/云函数可读写 |
| `transfer_sync_records` | 「跟着穿」独立收藏记录 | 仅管理端/云函数可读写 |
| `transfer_post_reports` | 社区内容举报记录 | 仅管理端/云函数可读写 |

完成以上 5 步，在微信开发者工具点击「编译」，即可立即使用属于自己的 AI 衣橱管理工具！

### 🔗 配套服务版本兼容与工程文档

| wardrobe（本仓库） | wardrobe-api | 接口契约 |
|---|---|---|
| `v1.1.x` | `v1.1.x`（模式 A 可选；模式 B 无需部署；向下兼容 `v1.0.x`） | `POST/GET /v1/wardrobe/transparent-tasks`、`POST /v1/wardrobe/precheck`、`POST /v1/wardrobe/describe`、`GET /health/ready`，HMAC 短时令牌（`RELAY_SIGNING_SECRET`） |

更多文档：[阿里云无服务器部署](./docs/deployment-aliyun-serverless.md) · [wardrobe-api 部署](./docs/deployment-wardrobe-api.md) · [CloudBase CLI 批量部署](./docs/cloudbase-cli-deploy.md) · [上线前检查清单](./docs/deployment-checklist.md) · [自定义皮肤指南](./docs/skin-authoring.md) · [自动化 UAT 指南](./docs/uat-guide.md) · [错误码排障](./docs/error-codes.md) · [隐私与合规](./docs/privacy-and-compliance.md) · [升级至 v1.0.0](./docs/upgrade-v1.md)

### 🧪 本地回归测试与门禁

需要 Node.js 18+。首次运行先安装 `aiGateway` 云函数依赖（`pngjs` 等）：

```bash
npm run setup        # 安装测试所需的云函数依赖
npm run verify:all   # 一键运行脱敏检查 + 仓库自检 + 皮肤 WCAG 校验 + 冒烟检查 + 84 套离线回归测试
```

### 🔒 隐私与第三方服务说明

本项目是自托管工具，**部署者即数据控制者**，请在上线前阅读：

- **数据存放**：衣物图片、穿搭记录、旅行计划与个人资料保存在部署者自己的微信云开发环境（云数据库 + 云存储）中，本仓库作者无法访问。
- **发送给第三方的数据**：
  - 衣物照片会经 `wardrobe-api` 发送给部署者配置的图像 / 视觉模型服务（默认 ArcAI，见 `cloudfunctions/aiGateway`），用于透明底生成与属性识别；
  - 穿搭推荐、旅行清单所需的衣橱摘要与天气信息会发送给配置的文本模型（`LLM_HOST` 或 ArcAI）；
  - 定位坐标会发送给天行数据（tianapi）用于逆地理编码与天气查询；
  - 社区发帖的文本与图片会提交给微信内容安全接口（`msgSecCheck` / `imgSecCheck`）。
- **上线前必做**：小程序已声明 `scope.userLocation` 与 `requiredPrivateInfos: ["getLocation"]`。正式发布前，请在微信公众平台「设置 → 服务内容声明 → 用户隐私保护指引」中如实填写位置信息、相册/照片等用途，否则相关接口会被拦截且无法通过审核。
- **第三方服务**：各模型与接口服务的费用、可用性与数据处理政策由对应服务商负责，请自行确认其服务条款。本项目按「原样」提供，不对第三方服务的输出结果作任何保证。

### 🤝 参与贡献

欢迎提交 Issue 与 Pull Request，提交前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 与 [行为准则](./CODE_OF_CONDUCT.md)。安全漏洞请按 [SECURITY.md](./SECURITY.md) 私下报告，**不要**公开提 Issue。版本变化见 [CHANGELOG.md](./CHANGELOG.md)。

### 📜 许可协议（AGPL-3.0 + 商业授权）

本项目采用**双许可**，详见 [COMMERCIAL-LICENSE.md](./COMMERCIAL-LICENSE.md)：
- **开源许可 [GNU AGPL-3.0](./LICENSE)（免费）**：可自由使用、修改、部署（含商业用途）。若你修改了代码并通过小程序 / 网络向用户提供服务，必须向这些用户提供修改后的完整源码（同样以 AGPL-3.0 授权），并保留版权与许可声明。
- **商业许可（付费）**：如需闭源商用（闭源商业小程序、SaaS、代部署后交付闭源版本等）、不想履行 AGPL 义务，请通过 Issue（标题注明「商业授权」）或提交记录中的邮箱联系作者。


---

<a id="english"></a>
## English

> **Deploy once on WeChat CloudBase and immediately own your personal AI wardrobe management tool.**
>
> No traditional backend servers to maintain—your garments, outfit history, and travel packing lists live entirely inside your own WeChat CloudBase environment. Combined with the companion **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** service and AI models, you get automated transparent garment processing, weather-aware daily outfit matching, wardrobe diagnostics, and AI travel packing lists out of the box.

> 📜 **License (AGPL-3.0 + Commercial dual license)**: This project is open source under the [GNU AGPL-3.0](./LICENSE) and free for personal and commercial use. If you modify it and offer it to users over a network (Mini Program, web, API), **you must publish your complete modified source code under AGPL-3.0**. A [commercial license](./COMMERCIAL-LICENSE.md) is available if you prefer not to.

### 📱 Live Demo (WeChat Mini Program: 饭饭ootd)

Scan the WeChat Mini Program code below to try the live demo (**饭饭ootd**) directly in WeChat:

<p align="left">
  <img src="./docs/screenshots/miniprogram-qrcode.png" width="180" alt="WeChat Mini Program QR Code (饭饭ootd)" />
</p>

### 📱 Screenshots

| Daily Outfit | My Wardrobe | Travel Packing | Community | Profile |
| :---: | :---: | :---: | :---: | :---: |
| <img src="./docs/screenshots/home.png" width="160" alt="Daily Outfit" /> | <img src="./docs/screenshots/wardrobe.png" width="160" alt="My Wardrobe" /> | <img src="./docs/screenshots/travel.png" width="160" alt="Travel Packing" /> | <img src="./docs/screenshots/inspiration.png" width="160" alt="Community" /> | <img src="./docs/screenshots/profile.png" width="160" alt="Profile" /> |

### ✨ Key Highlights

- **Ready to Own on WeChat CloudBase**: Built with native WeChat Mini Program + WeChat CloudBase (Cloud Functions, Cloud Database, Cloud Storage). Once deployed to your own CloudBase environment, you own a private, self-hosted AI wardrobe assistant with full control over your data.
- **Clean Transparent Garment Cataloging**: Upload real photos of your clothes; [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) handles precheck, transparent PNG cutout generation, and structured recognition (category, colors, seasons, temperature range, thickness, material) automatically.
- **Weather-Aware Daily Outfit Recommendations**: Recommends practical outfits strictly from **your actual wardrobe** across 4 scenes (Commute, Casual, Refined, Sport), factoring in local weather, temperature sensitivity, body profile, and style preferences—with an interactive drag-and-scale outfit canvas.
- **Wear Tracking & Wardrobe Diagnostics**: Confirming an outfit automatically increments each item's `wearCount` and updates `lastWornAt`, computing Cost Per Wear (CPW) and generating a built-in wardrobe diagnosis (category balance, idle ratio, best-value item, and gap suggestions).
- **Travel Outfits & AI Packing Checklists**: Plan daily travel outfits against destination weather forecasts and generate smart supplemental packing checklists with one tap.
- **Outfit Sharing Community with Built-in Moderation**: Share multi-item outfits, save community looks to a dedicated "Follow Outfit" collection without polluting your personal garment inventory, and enforce WeChat `msgSecCheck` (v2), `imgSecCheck`, owner-only deletion, and user reporting.

### 🎨 10 Built-in WCAG AA Skins (1-Command Deploy Selection + Live Switching)

Ship with 10 curated skins (`cream`, `sage`, `obsidian` Dark Mode, `sakura`, `denim`, `lavender`, `caramel`, `mono`, `slate`, `matcha`), all verified in CI for 20 CSS custom properties and `>= 4.5:1` WCAG AA contrast:

```bash
npm run theme:list           # list all 10 built-in skins
npm run theme:set -- sage    # set default skin at deploy time (add --lock to hide runtime picker)
npm run theme:check          # verify tokens & WCAG AA contrast
```

### 🧩 Dual Deployment Modes (Choose Mode A or Mode B)

Switch via `WARDROBE_TRANSPARENT_PROVIDER` in `aiGateway`:

- **Mode A — Companion `wardrobe-api` (`fastapi`, default)**: Pairs with **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** (`v1.0.x`) for dedicated background task queues, rate limits, quotas, multi-channel vision fallback, and HMAC-signed relay authentication.
- **Mode B — Zero-Server Aliyun Direct (`aliyun-dashscope`)**: Runs 100% inside WeChat CloudBase with **no backend server**—splits async image-to-image (`X-DashScope-Async: enable`), status polling, pure-JS border flood-fill alpha matting, and attribute parsing into `<60s` steps (see [docs/deployment-aliyun-serverless.md](./docs/deployment-aliyun-serverless.md)).

### 🚀 5-Step Quick Deployment on WeChat CloudBase

1. **Configure Mini Program & CloudBase**:
   - Replace `"appid": "touristappid"` in [project.config.json](./project.config.json) with your WeChat Mini Program `AppID`.
   - Enable CloudBase in WeChat DevTools and set your `envId` in [miniprogram/envList.js](./miniprogram/envList.js) (or copy `cloudbaserc.json.example` for CloudBase CLI batch deployment).
2. **Choose Transparent Processing Mode**:
   - Mode A: deploy **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** (`v1.0.x`) and note its HTTPS origin & `RELAY_SIGNING_SECRET`.
   - Mode B: set `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope` and configure `ALIYUN_*` env vars directly in `aiGateway`.
3. **Deploy All 11 Cloud Functions**:
   - Upload and deploy all 11 functions under `cloudfunctions/` (`initCloudDb`, `aiGateway`, `wardrobeMatting_Worker`, `aiClothParse`, `aiMatchOutfit`, `aiWeatherRecommendationCheck`, `aiTravelPackingList`, `weatherNow`, `reverseGeocode`, `transfer`, `authLogin`).
   - Raise AI function timeouts to `60s` and deploy the timer trigger for `wardrobeMatting_Worker`.
4. **Set Environment Variables** (template in [config/ai.env.example](./config/ai.env.example)):
   - Verify `aiGateway` via `{"action": "envCheck"}`. Keyless Open-Meteo weather fallback is supported in `weatherNow` via `WEATHER_PROVIDER=open-meteo`.
5. **Initialize All 11 Cloud Database Collections**:
   - Invoke `initCloudDb` once to idempotently create all 11 collections, then apply recommended permissions (see [docs/deployment-checklist.md](./docs/deployment-checklist.md)).

Hit **Compile** in WeChat DevTools and enjoy your own private AI wardrobe manager!

### 🧪 Local Verification & Regression Tests

Requires Node.js 18+.

```bash
npm run setup        # install cloud-function dependencies needed by tests (pngjs, etc.)
npm run verify:all   # runs public sanitization guard + doctor + theme WCAG check + smoke check + 84 offline test suites
```

### 🔒 Privacy & Third-Party Services

This is a self-hosted tool, so **whoever deploys it is the data controller**.

- **Where data lives**: Garment photos, outfit history, travel plans, and profiles are stored in the deployer's own WeChat CloudBase environment. The authors of this repository have no access to it.
- **What is sent to third parties**: garment photos go through `wardrobe-api` to the configured image/vision model provider (ArcAI by default); wardrobe summaries and weather data go to the configured text model (`LLM_HOST` or ArcAI); location coordinates go to TianAPI for reverse geocoding and weather; community posts are checked by WeChat content security APIs (`msgSecCheck` / `imgSecCheck`).
- **Before going live**: The Mini Program declares `scope.userLocation` and `requiredPrivateInfos: ["getLocation"]`. Complete the *User Privacy Protection Guidelines* in the WeChat MP admin console, or location APIs will be blocked and review will fail.
- **Third-party services**: Costs, availability, and data handling of model and API providers are governed by their own terms. This project is provided "as is" with no warranty about third-party output.

### 🤝 Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and the [Code of Conduct](./CODE_OF_CONDUCT.md). Report vulnerabilities privately as described in [SECURITY.md](./SECURITY.md). See [CHANGELOG.md](./CHANGELOG.md) for release notes.

### 📜 License (AGPL-3.0 + Commercial)

This project is **dual-licensed**; see [COMMERCIAL-LICENSE.md](./COMMERCIAL-LICENSE.md):
- **Open source, [GNU AGPL-3.0](./LICENSE) (free)**: use, modify, and deploy freely, including commercially. If you modify the code and serve users over a network, you must offer them the complete corresponding source under AGPL-3.0 and keep all notices.
- **Commercial license (paid)**: for closed-source commercial use (proprietary Mini Programs, SaaS, closed-source client deliveries) without AGPL obligations. Open an issue titled "Commercial license" or use the email in the commit history.


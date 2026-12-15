# AI 衣橱（AI Wardrobe）

[简体中文](#中文说明) | [English](#english)

---

<a id="中文说明"></a>
## 中文说明

> **只要在微信云开发完成部署，你就能立刻拥有一套完全属于自己的私人 AI 衣橱管理工具。**
>
> 无需自建传统后端服务器，衣物数据、穿搭记录与行程清单全部保存在你自己的微信云开发环境中；结合配套的 **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** 服务与 AI 模型，实现透明底衣物整理、天气穿搭推荐、衣橱诊断与旅行打包全流程自动化。

> ⚠️ **开源协议提醒（禁止商用）**：本项目采用 [非商业开源许可协议（LICENSE）](./LICENSE)，仅限个人学习、研究与非商业自用，**严禁任何未经授权的商业用途**（含售卖源码、收费代部署、商业化运营等）。

### ✨ 为什么选择这套方案？

- **微信云开发开箱即用**：基于微信小程序原生开发 + 微信云开发（云函数 / 云数据库 / 云存储），按步骤部署云函数并填好环境变量，即可拥有独立可控的私人 AI 衣橱，所有数据归自己所有。
- **AI 透明底入库，告别杂乱衣柜**：上传任意实拍衣物照片，通过 [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) 自动完成预检、透明底抠图生成与品类/颜色/季节/气温/材质结构化识别，衣橱整齐如电商图鉴。
- **基于真实衣橱的每日穿搭**：结合定位天气、体感温度、个人身高体重与风格偏好，直接用**你自己的衣服**生成通勤、轻松、精致、运动四大场景穿搭，并支持画布自由拖拽/缩放搭配。
- **穿着闭环与衣橱资产诊断**：每次确认穿搭自动累加穿着频次（`wearCount`），自动计算单次穿着成本（CPW），内置衣橱品类占比、闲置率与性价比之星诊断。
- **旅行穿搭与 AI 打包清单**：按目的地天气规划每日旅行穿搭，一键让 AI 生成查漏补缺的行李清单。
- **穿搭灵感社区（内建合规安全）**：支持多选单品发布整套穿搭、点赞、独立收藏「跟着穿」（不污染个人单品库），集成微信文本 2.0（`msgSecCheck`）与图片安全检测（`imgSecCheck`）及删帖/举报治理。

### 🧩 配套 API 服务：[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)

本项目的衣物透明底生成与结构化识图能力，依赖配套后端项目 **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** 提供异步透明图处理接口：

- **配套仓库**：https://github.com/hwl931674931/wardrobe-api （请与本项目一同部署，并在云函数 `aiGateway` 的环境变量 `WARDROBE_TRANSPARENT_BASE_URL` 中指向你部署好的 `wardrobe-api` HTTPS 服务地址）
- **交互方式**：小程序不直连外部模型与密钥，统一由云函数 `wardrobeMatting_Worker` → `aiGateway` 签发 HMAC 短时凭证（`RELAY_SIGNING_SECRET`）后调用 `wardrobe-api` 的 `/v1/wardrobe/transparent-tasks` 创建与轮询任务，并将校验后的透明 PNG 转存到你的微信云存储。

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

#### 第 2 步：部署配套服务 `wardrobe-api`
1. 拉取并部署 **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** 项目到支持 HTTPS 的服务器或容器平台。
2. 记下服务的 HTTPS 根地址（不带末尾路径，例如 `https://api.your-domain.com`）以及与服务端一致的签名密钥 `RELAY_SIGNING_SECRET`。

#### 第 3 步：上传并部署云函数
在微信开发者工具中，依次对 `cloudfunctions/` 下全部 **10 个云函数**右键选择「上传并部署：云端安装依赖」：

| 云函数 | 用途 | 推荐超时时间 |
|---|---|---|
| `aiGateway` | 统一 AI 网关（透明图任务转发、视觉识图、通用文本推荐路由） | 60s |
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
| `aiGateway` | `WARDROBE_TRANSPARENT_PROVIDER` | 建议 | 默认 `fastapi`（对接 `wardrobe-api`） |
| `aiGateway` | `WARDROBE_TRANSPARENT_BASE_URL` | **是** | `wardrobe-api` 的 HTTPS 根地址（不含路径） |
| `aiGateway` | `RELAY_SIGNING_SECRET` | **是** | 与 `wardrobe-api` 约定的 HMAC 签名密钥 |
| `aiGateway` | `ARCAI_VISION_API_KEY` | **是** | 视觉识图模型 API Key |
| `aiGateway` | `ARCAI_VISION_MODEL` | **是** | 视觉识图模型名称 |
| `aiGateway` | `LLM_HOST` / `LLM_API_KEY` / `LLM_MODEL` | 可选 | 独立文本模型（OpenAI 兼容接口）；不配时自动回落 ArcAI 通道 |
| `aiGateway` | `AI_GATEWAY_FUNCTION_TIMEOUT_MS` | 建议 | 与控制台超时保持一致，建议 `60000` |
| `weatherNow` / `reverseGeocode` | `API_KEY` | **是** | 天气与地理接口密钥 |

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

### 🧪 本地回归测试

```bash
node tools/localdebug/test-gateway-routing.js
node tools/localdebug/test-arcai-worker.js
node tools/localdebug/test-improvements.js
node tools/localdebug/test-ai-stage-report.js
node tools/localdebug/test-item-title.js
node tools/localdebug/test-warm-budget.js
```

### 📜 开源协议（禁止商用）

本项目遵循 [LICENSE](./LICENSE) 中的**非商业开源许可协议**：
- ✅ 允许个人免费克隆、部署到自己的微信云开发环境、学习研究、二次修改与非商业分享。
- ❌ **严禁**任何未经版权方书面授权的商业用途（包括但不限于售卖源码、付费代部署、商业化运营小程序或商业 SaaS 集成）。

---

<a id="english"></a>
## English

> **Deploy once on WeChat CloudBase and immediately own your personal AI wardrobe management tool.**
>
> No traditional backend servers to maintain—your garments, outfit history, and travel packing lists live entirely inside your own WeChat CloudBase environment. Combined with the companion **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** service and AI models, you get automated transparent garment processing, weather-aware daily outfit matching, wardrobe diagnostics, and AI travel packing lists out of the box.

> ⚠️ **License Notice (Non-Commercial Only)**: This project is released under a [Non-Commercial Open Source License](./LICENSE). It is free for personal use, learning, and research. **Any commercial use without prior written authorization from the author is strictly prohibited.**

### ✨ Key Highlights

- **Ready to Own on WeChat CloudBase**: Built with native WeChat Mini Program + WeChat CloudBase (Cloud Functions, Cloud Database, Cloud Storage). Once deployed to your own CloudBase environment, you own a private, self-hosted AI wardrobe assistant with full control over your data.
- **Clean Transparent Garment Cataloging**: Upload real photos of your clothes; [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) handles precheck, transparent PNG cutout generation, and structured recognition (category, colors, seasons, temperature range, thickness, material) automatically.
- **Weather-Aware Daily Outfit Recommendations**: Recommends practical outfits strictly from **your actual wardrobe** across 4 scenes (Commute, Casual, Refined, Sport), factoring in local weather, temperature sensitivity, body profile, and style preferences—with an interactive drag-and-scale outfit canvas.
- **Wear Tracking & Wardrobe Diagnostics**: Confirming an outfit automatically increments each item's `wearCount` and updates `lastWornAt`, computing Cost Per Wear (CPW) and generating a built-in wardrobe diagnosis (category balance, idle ratio, best-value item, and gap suggestions).
- **Travel Outfits & AI Packing Checklists**: Plan daily travel outfits against destination weather forecasts and generate smart supplemental packing checklists with one tap.
- **Outfit Sharing Community with Built-in Moderation**: Share multi-item outfits, save community looks to a dedicated "Follow Outfit" collection without polluting your personal garment inventory, and enforce WeChat `msgSecCheck` (v2), `imgSecCheck`, owner-only deletion, and user reporting.

### 🧩 Companion API Service: [wardrobe-api](https://github.com/hwl931674931/wardrobe-api)

The transparent garment generation and structured garment parsing pipeline (`arcai-transparent-v1`) relies on the companion backend project **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)**:

- **Companion Repository**: https://github.com/hwl931674931/wardrobe-api (deploy it alongside this Mini Program and point `WARDROBE_TRANSPARENT_BASE_URL` in the `aiGateway` Cloud Function to your deployed `wardrobe-api` HTTPS origin).
- **How It Connects**: The Mini Program client never holds external AI keys. `wardrobeMatting_Worker` calls `aiGateway`, which signs short-lived HMAC relay tokens (`RELAY_SIGNING_SECRET`) to create and poll jobs on `wardrobe-api` (`/v1/wardrobe/transparent-tasks`), verifies alpha transparency, and saves the resulting PNG directly into your WeChat Cloud Storage.

### 🚀 5-Step Quick Deployment on WeChat CloudBase

1. **Configure Mini Program & CloudBase**:
   - Replace `"appid": "touristappid"` in [project.config.json](./project.config.json) with your WeChat Mini Program `AppID`.
   - Enable CloudBase in WeChat DevTools and set your `envId` in [miniprogram/envList.js](./miniprogram/envList.js) (or run `.\scripts\apply-env.ps1` with `CLOSET_CLOUD_ENV_ID`).
2. **Deploy `wardrobe-api`**:
   - Deploy **[wardrobe-api](https://github.com/hwl931674931/wardrobe-api)** to an HTTPS endpoint and note its origin URL and `RELAY_SIGNING_SECRET`.
3. **Upload & Deploy the 10 Cloud Functions**:
   - In WeChat DevTools, upload and deploy all 10 functions under `cloudfunctions/` with cloud dependency installation (`aiGateway`, `wardrobeMatting_Worker`, `aiClothParse`, `aiMatchOutfit`, `aiWeatherRecommendationCheck`, `aiTravelPackingList`, `weatherNow`, `reverseGeocode`, `transfer`, `authLogin`).
   - Raise function timeouts in CloudBase Console (recommended `60s` for AI functions) and deploy the timer trigger for `wardrobeMatting_Worker`.
4. **Set Environment Variables** (per function in CloudBase Console; template in [config/ai.env.example](./config/ai.env.example)):
   - `aiGateway`: `WARDROBE_TRANSPARENT_BASE_URL`, `RELAY_SIGNING_SECRET`, `ARCAI_VISION_API_KEY`, `ARCAI_VISION_MODEL`, optional `LLM_HOST` / `LLM_API_KEY` / `LLM_MODEL`, and `AI_GATEWAY_FUNCTION_TIMEOUT_MS=60000`.
   - `weatherNow` / `reverseGeocode`: `API_KEY`.
   - Verify `aiGateway` in the CloudBase Console using `{"action": "envCheck"}`.
5. **Create Cloud Database Collections**:
   - Creator read/write: `user_states`, `wardrobe_items`, `outfit_records`, `ai_recommendation_records`, `travel_plans`.
   - Admin / Cloud Function only: `weather_cache`, `transfer_posts`, `transfer_post_favorites`, `transfer_post_views`, `transfer_sync_records`, `transfer_post_reports`.

Hit **Compile** in WeChat DevTools and enjoy your own private AI wardrobe manager!

### 📜 License (Non-Commercial Only)

Licensed under the [Non-Commercial Open Source License](./LICENSE):
- ✅ **Allowed**: Free personal use, self-hosting on your own WeChat CloudBase environment, learning, academic research, modification, and non-commercial sharing.
- ❌ **Prohibited**: Any commercial use without prior written authorization from the copyright holder (including selling the source code, paid deployment services, commercial Mini Program operations, or commercial SaaS integration).

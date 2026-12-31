# Changelog

本文件记录所有对使用者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Added
- **性价比回本榜与高沉没成本预警**（`utils/cpw-leaderboard` + `pages/profile`）：自动评选均次成本最低的省钱冠军单品，并量化高沉没成本衣物还需穿几次达到目标回本线，接入个人中心卡片。
- **四季气候覆盖率与温区断层体检**（`utils/capsule-weather-fit` + `pages/wardrobe`）：按炎热 / 温和 / 微凉 / 寒冷四大温区加权评估当季衣橱完备度并定位短板温区，接入衣橱诊断面板。
- **「一衣多穿」3 套灵感生成器**（`utils/outfit-remix` + `pages/wardrobe`）：围绕衣橱低穿着单品自动生成「利落通勤 / 周末松弛 / 质感约会」3 套差异化搭法，激活闲置衣物利用率，接入衣橱诊断面板。
- **旅行多日气温骤变与增减衣差值提醒**（`utils/weather-pack-delta` + `pages/travel`）：扫描行程每日最高/低温与降水天数，自动触发大温差洋葱打包、雨具与 8℃ 以下厚外套提示，接入旅行胶囊卡片。
- **衣橱断舍离流转分诊顾问**（`utils/donation-advisor` + `pages/wardrobe`）：自动对低穿着闲置单品按二手回血（附残值估算）、公益捐赠与百搭色再搭激活三轨分流，接入衣橱诊断面板。
- **个人风格 DNA 原型雷达引擎**（`utils/style-dna` + `pages/profile`）：融合衣橱单品属性与穿搭记录频次识别极简通勤、松弛知识分子、街头潮流、复古文艺、户外机能 5 维主副原型，接入个人中心卡片。
- **智能洗衣分批与护理排程引擎**（`utils/laundry-planner` + `pages/wardrobe`）：自动按浅色机洗、深色牛仔、真丝羊绒冷水手洗与大衣羽绒干洗将待洗衣物分桶分组，预警深浅串色与娇贵混洗风险，接入衣橱诊断面板。
- **行李箱精细称重与登机限额预警**（`utils/packing-weight` + `pages/travel`）：按单品品类与面料估算衣物重量与箱体自重，实时对照 10kg 登机限额并标出 Top 3 优先减重单品，接入旅行胶囊卡片。

### Fixed
- **旅行出发日期合法性校验**（`utils/travel-day-helper`，感谢社区贡献者 `WilliamHwong` 提交 PR #8 / Closes #7）：拒绝不存在的日历日期（如 `2025-02-29`、`2026-04-31`），避免 `Date.UTC` 静默顺延。

## [v1.7.0] - 2026-12-31

汇总 **Wave 16 – Wave 20** 五大里程碑重磅更新：10×10 胶囊穿搭挑战、60/30/10 黄金配色矩阵、难搭「孤岛单品」拯救、身形比例建议、14 天重复疲劳检测、场合着装礼仪、面料叠穿舒适度、廓形比例平衡、鞋包配饰呼应与出门 10 秒快检清单（全仓离线回归测试增至 **140 套**，14 套 WCAG AA 皮肤全量零裸色值门禁通过）。

### Added
- **鞋履与包袋配饰呼应引擎**（`utils/shoe-bag-matcher` + `pages/home`）：结合当前穿搭色系、场合正式度与雨雪防护从个人衣橱优选鞋履与包袋呼应方案，接入首页搭配卡片。
- **出门 10 秒快检与防踩坑清单**（`utils/commute-readiness` + `pages/home`）：联动降水溅污、昼夜大温差、高紫外线/大风及正式场合细节，在首页给出精简出门提醒。
- **面料叠穿舒适度引擎**（`utils/fabric-compat` + `pages/home`）：结合天气温湿度检测羊毛/针织/化纤/真丝/牛仔叠穿的静电、闷热与勾丝起球风险，在首页搭配卡片实时提示。
- **穿搭廓形比例平衡引擎**（`utils/silhouette-balance` + `pages/home`）：解析上装/外套与下装松紧及衣长组合（上短下长、上松下紧、全宽松腰线提醒等），在首页实时展示版型比例建议。
- **穿搭重复疲劳与新鲜度评分**（`utils/outfit-fatigue` + `pages/profile-records`）：分析近 14 次穿搭记录计算 0～100 新鲜度分并提醒近期连穿高频单品。
- **场合着装礼仪检查器**（`utils/dress-code` + `pages/home`）：针对通勤、面试、商务、婚礼宾客、轻户外等场景给出得体认证与避雷提示，接入首页搭配卡片。
- **衣橱「孤岛单品」检测与拯救建议**（`utils/outfit-islands` + `pages/wardrobe`）：计算每件单品的衣橱可搭连线数，在衣橱诊断面板自动揪出难搭孤岛单品并给出基础色拯救方案。
- **身形比例与版型穿搭贴士**（`utils/fit-profile` + `pages/profile`）：结合个人身高/体重/性别提供正向剪裁与比例建议，接入个人中心卡片。
- **10×10 / 7×7 / 333 胶囊穿搭挑战引擎**（`utils/capsule-challenge` + `pages/profile-records`）：自动精选百搭挑战单品池并在穿搭记录「周计划」视图顶部展示 10×10 挑战进度条。
- **色系黄金比例 60/30/10 矩阵诊断**（`utils/color-matrix` + `pages/wardrobe`）：分析衣橱基础色、过渡色与提亮色占比并在衣橱诊断面板给出量化评分与补色建议。

## [v1.6.0] - 2026-12-30

汇总 **Wave 11 – Wave 15** 五大里程碑重磅更新：个人审美反馈飞轮、首页 OOTD 杂志海报导出、7 天周穿搭排班、换季收纳与极简旅行胶囊、资产回血账本、购前理性评估器与年度穿搭战报。

### Added
- **个人穿搭战报（Wardrobe Wrapped）**（`utils/wardrobe-wrapped` + `pages/profile`）：一键生成包含「衣橱风格人格称号」、KPI 四宫格、本命战袍、省钱冠军与分享文案复制的专属穿搭战报弹窗。
- **购前理性买衣评估器**（`utils/purchase-advisor` + `pages/wardrobe`）：订单/清单导入预览实时评估重复单品数、现有衣橱搭配兼容数、回本穿着次数与 0～100 理性建议分。
- **穿搭灵感社区偏好个性化排序**（`utils/community-ranker` + `pages/inspiration`）：发现流结合个人 `tasteProfile` 智能重排并在帖子卡片展示「契合偏好」标签。
- **衣橱资产与闲置回血账本**（`utils/wardrobe-budget` + `pages/profile`）：核算总投入、闲置沉没成本、已售出回血、净投入、均次 CPW 与年度预算健康度，接入个人中心资产卡片。
- **全天温差洋葱叠穿提醒**（`utils/temp-curve` + `pages/home`）：当早晚温差 ≥ 8℃ 时在首页天气卡片自动展示洋葱叠穿建议，结合个人冷热敏感度动态调整。
- **智能换季收纳规划**（`utils/seasonal-rotation` + `pages/wardrobe`）：自动拆分当季主力、反季待收纳与备换下季单品，附羽绒/羊毛/真丝/皮具专属防潮防虫收纳贴士并接入衣橱诊断面板。
- **极简旅行胶囊行李估算**（`utils/travel-capsule` + `pages/travel`）：按行程天数与低温优选百搭中性单品、估算行李重量（kg）与省空间比例，接入旅行页顶部胶囊估算卡片。
- **个人审美反馈飞轮**（`utils/taste-profile` + `pages/home` + `pages/profile`）：首页确认穿搭（+3）与手动替换单品（-1/+1.5）自动沉淀个人配色/风格偏好权重，并在个人中心实时展示「个人审美画像」与默契度。
- **首页 OOTD 杂志海报 Canvas 2D 一键导出**（`pages/home` 接入 `utils/poster-layout` + `utils/poster-renderer`）：支持跟随全部 14 套皮肤配色生成 750×1200 OOTD 海报并一键保存相册。
- **穿搭记录页「周计划」7 天自动排班视图**（`pages/profile-records` 接入 `utils/weekly-planner`）：列表 / 月历 / 周计划三视图切换，支持一键换一组排班。
- **离线性能基准与架构护城河白皮书**（`tools/bench-offline.js`、`docs/architecture-moat.md`），全仓离线回归测试增至 **125 套**。

## [v1.5.0] - 2026-12-30

降低衣橱冷启动录入摩擦：上线电商订单/购物清单一键批量入库、相册批量去重引擎，并在衣橱页正式接入面料洗护状态与待洗篮管理。

### Added
- **电商订单 / 购物清单一键拆单入库**（`utils/order-import` + `pages/wardrobe`）：支持从淘宝/京东/小红书粘贴多行商品标题或剪贴板一键导入，自动清洗营销词、提取价格/品类/颜色/季节/面料并智能去重，秒级批量录入当前衣橱空间。
- **批量相册图片指纹去重引擎**（`utils/batch-ingest`）：按尺寸/字节大小/文件名生成稳定指纹，多图批量导入前自动过滤同批与已有重复图（与 `wardrobe-api v1.5.0` 的 `POST /v1/wardrobe/ingest-check` 感知哈希去重配套）。
- **衣橱卡片洗护徽章与待洗篮开关**（`pages/wardrobe` 接入 `utils/garment-care`）：卡片直接展示「清洗中 / 待清洗 / 建议送洗」状态，单品编辑弹窗新增「清洗中（移入待洗篮）」开关并自动给出面料洗护建议（洗净取消后自动清零本轮穿着计数）。
- 新增 3 套离线回归测试，全仓离线测试增至 **110 套**。

## [v1.4.0] - 2026-12-30

全栈安全能力对齐 `wardrobe-api v1.4.0`（密钥熵值体检、路径穿越拦截、429/413 精细错误码），并正式上线多衣橱空间切换、个人中心打卡勋章与常穿榜、面料洗护状态与 7 天周穿搭引擎。

### Added
- **云端网关安全强化与 `wardrobe-api v1.4.0` 全面对齐**（`cloudfunctions/aiGateway/index.js`，`AI_GATEWAY_BUILD = 2026-12-30.1`）：
  - `signRelayToken` 与入参守卫新增严格 `user_hash`（64 位小写 hex）校验与 `itemId` 路径穿越（`..` / 控制字符）拦截。
  - `requestHttps` 透传 `Retry-After` 与 `wardrobe-api v1.4.0` 安全错误码（`AUTH_TEMPORARILY_BLOCKED`、`PAYLOAD_TOO_LARGE`、`RATE_LIMITED` 等）。
  - `envCheck` 新增离线密钥强度与熵值审计（`securityWarnings` / `securityOk`，绝不泄露明文密钥），并同步接入个人中心「系统与存储自检」弹窗（`utils/env-check-summary` + `utils/error-catalog`）。
- **个人中心穿搭打卡勋章与常穿 TOP 3 卡片**（`pages/profile` 接入 `utils/profile-streak`）：登录态实时展示当前打卡段位（初入衣橱 → 穿搭达人 → 衣橱主理人 → 风格 ICON）、升级进度、最常穿搭场景及常穿 TOP 3 单品榜。
- **我的衣橱多空间切换器**（`pages/wardrobe` 接入 `utils/multi-wardrobe`）：衣橱页顶部新增多空间胶囊条，支持在「我的衣橱」与自定义空间（如伴侣衣橱、换季收纳，最多 5 个）间一键切换与新建。
- **面料洗护与待洗篮纯逻辑引擎**（`utils/garment-care`）：按真丝/羊毛/羊绒/羽绒/牛仔/皮具/亚麻/贴身/外套自动匹配洗护建议与推荐穿着周期，支持待洗/清洗中状态无副作用流转与汇总。
- **7 天温度自适应周穿搭规划引擎**（`utils/weekly-planner`）：结合 7 天预报温度自动排班周一至周日穿搭（自动排除已售与清洗中单品、低温自动加外套、尽量不重复），支持单日槽位替换与周胶囊摘要。
- 新增 6 套离线测试（覆盖网关安全体检、v1.4.0 错误码、洗护引擎、周穿搭引擎与页面接线验证），全仓离线回归测试增至 **107 套**。

## [v1.3.0] - 2026-12-30

兑现 [Roadmap #3](https://github.com/hwl931674931/wardrobe/issues/3) 核心高票需求：穿搭月历视图、智能补衣建议、14 套 WCAG AA 皮肤、OOTD 杂志海报引擎与核心页面纯逻辑抽离。

### Added
- **穿搭月历视图**（`utils/calendar-grid` + `pages/profile-records`）：穿搭记录页新增「列表 / 月历」双视图切换，支持周一至周日 7 列月历网格、打卡圆点标记、按月前后翻页及点击单日筛选当日穿搭。
- **智能缺衣购买建议引擎**（`utils/wardrobe-gap` + `pages/wardrobe`）：基于胶囊衣橱品类占比、四季覆盖度与中性/提亮色均衡度输出 0～100 胶囊均衡分与 Top 3 优先补衣建议卡片，已直接接入衣橱诊断面板。
- **14 套内置 WCAG AA 皮肤（新增 4 套）**：新增 `linen`（无印亚麻）、`midnight`（深海午夜 · 第二款暗夜模式）、`burgundy`（复古酒红）与 `terracotta`（赤陶美拉德），全皮肤强制通过 20 项 CSS Token、≥ 4.5:1 对比度与 11 个 WXSS 零裸色值门禁。
- **OOTD 杂志风海报布局与 Canvas 2D 渲染器**（`utils/poster-layout` + `utils/poster-renderer`）：支持跟随全部 14 套皮肤配色的 750×1200 杂志风 OOTD 分享海报排版与纯逻辑 Canvas 渲染。
- **核心页面纯逻辑模块与多衣橱基础**：抽离 `home-canvas-state`、`home-weather-presenter`、`travel-day-helper`、`profile-streak`（打卡勋章进阶与常穿榜）与 `multi-wardrobe`（家庭多衣橱空间管理基础），全仓离线回归测试增至 **101 套**，真模拟点击 UAT 增至 **17 项**。

## [v1.2.0] - 2026-12-27

全栈成熟度、多皮肤一致性、架构解耦与自动化工程门禁全面升级。

### Added
- **衣橱高频效率工具**（`utils/wardrobe-batch`）：支持 6 大色系色盘快捷筛选（复合色智能优先匹配）、批量管理模式（全选、批量打季节标签、批量标记闲置、批量删除），编辑单品时自动检测并提示同品类同色系相似单品，同时补齐首屏骨架屏与图片加载失败占位重试。
- **备份恢复云端同步 & CSV 导入**（`utils/wardrobe-csv` + `utils/wardrobe-backup-merge`）：个人中心支持从剪贴板自动识别 JSON / CSV（含中英文表头及 RFC-4180 引号转义）去重合并，登录态自动增量同步写回云端衣橱。
- **个人中心一键在线 `aiGateway envCheck` 探活**（`utils/env-check-summary`）：在「系统与存储自检」弹窗内新增「实测云端环境」按钮，实时回显当前生效的抠图模式（模式 A / 模式 B）与缺失环境变量名称（绝不暴露密钥明文）。
- **交互式初始化向导**（`npm run setup:wizard`）：引导生成已 gitignore 的本地 `cloudbaserc.json`、`project.private.config.json` 与默认皮肤配置，并输出对应部署模式的云端环境变量清单。
- **自动化工程门禁与发版流水线**：CI 接入 ESLint 静态检查（零报错）与 Node 内置 V8 覆盖率汇总（`npm run test:coverage`）；新增 `.github/dependabot.yml` 与 Tag 自动发 GitHub Release（`.github/workflows/release.yml`）；离线单测增至 **90 套**，真机模拟点击 UAT 扩展至 **16 项**。

### Changed
- **全站 11 个 WXSS 文件硬编码色值彻底收敛**：将全部 199 处裸 `#hex` 色值统一收口至 CSS 语义变量，并在 `npm run theme:check` 中新增 WXSS 硬编码色值守卫门禁，确保 10 套皮肤（含暗夜模式 `obsidian`）弹窗、卡片与标签视觉完全一致。
- **阿里云直连抠图边缘与构图升级**（`cloudfunctions/aiGateway/providers/aliyun-alpha.js`）：新增边缘背景色溢去白边（despill）与紧凑裁剪 + 统一留白居中（`centerAndPadRgba`），消除深色皮肤下白边光晕。
- **云开发客户端按业务域拆解**：将原 2,460 行 `miniprogram/utils/cloud.js` 拆分为 `cloud-core`、`cloud-weather`、`cloud-travel`、`cloud-media`、`cloud-community` 5 个领域模块，`cloud.js` 保持 39 个导出 100% 向后兼容。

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

[v1.7.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.7.0
[v1.6.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.6.0
[v1.5.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.5.0
[v1.4.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.4.0
[v1.3.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.3.0
[v1.2.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.2.0
[v1.1.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.1.0
[v1.0.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v1.0.0
[v0.4.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.4.0
[v0.3.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.3.0
[v0.2.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.2.0
[v0.1.0]: https://github.com/hwl931674931/wardrobe/releases/tag/v0.1.0
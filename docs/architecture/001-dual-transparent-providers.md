# ADR-001：透明底生图双引擎架构（FastAPI vs 阿里云纯云函数直连）

- **状态**：已采纳（v0.2.0）
- **日期**：2026-12-25

## 背景
微信小程序云开发云函数存在 **60 秒硬超时上限**。常规图生图/抠图模型同步耗时往往在 30～120 秒之间，直接在云函数内同步等待极易触发平台强杀（`-504003`），且容易造成重复扣费。

## 决策
在 `cloudfunctions/aiGateway` 中引入可插拔透明底引擎，通过环境变量 `WARDROBE_TRANSPARENT_PROVIDER` 一键切换两种模式：

1. **模式 A：`fastapi`（配套 `wardrobe-api`）**
   - 适用于已有容器/服务器的团队或高并发场景；提供独立 SQLite 任务状态机、配额限流、多通道视觉降级与原图 SSRF 防护。
2. **模式 B：`aliyun-dashscope`（免 `wardrobe-api` 纯云函数直连）**
   - 适用于个人零服务器快速部署。利用阿里云 DashScope 异步头 `X-DashScope-Async: enable`，将一次入库拆为 4 个独立短步，每步由 `wardrobeMatting_Worker` 定时器推进：
     - ① 预检（`< 35s`）
     - ② 提交异步任务拿 `task_id`（`< 15s`）
     - ③ 轮询任务、下载成图并用内置纯 JS 边界泛洪抠图 `aliyun-alpha.js` 生成透明 PNG 后转存云存储（`< 35s`）
     - ④ `aiClothParse` 识别衣物结构化属性（`< 30s`）

## 后果
- 两条链路共用同一套前端 UI、`wardrobeMatting_Worker` CAS 锁与状态机。
- 全部上游 HTTPS 地址与凭据通过环境变量注入，不写入任何硬编码真实域名。

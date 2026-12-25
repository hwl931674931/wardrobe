# 免 `wardrobe-api` 纯微信云函数部署指南（阿里云异步图生图版）

如果你没有独立的 Linux 服务器或容器平台，可以直接使用本项目的**模式 B（`aliyun-dashscope`）**——仅靠微信云开发云函数即可跑通完整的透明底衣物入库流程，且**每一步严格控制在 60 秒以内**。

## 1. 原理：如何保证每步不超过 60 秒？

```text
用户上传原图 → wardrobe_items (stage=precheck)
  ├─ 触发轮 1 (precheck, ~10s)：视觉模型预检是否为可入库衣物
  ├─ 触发轮 2 (submit,   ~3s) ：aiGateway 带 X-DashScope-Async: enable 提交阿里云图生图，立即拿回 task_id
  ├─ 触发轮 3 (poll,     ~15s)：轮询任务完成 → 下载白底成图 → 纯 JS 边界泛洪抠透明 → 转存微信云存储
  └─ 触发轮 4 (recognize,~15s)：aiClothParse 识别品类/颜色/季节/气温/材质 → stage=done
```

## 2. 配置步骤

1. **上传云函数**：在微信开发者工具中上传 `cloudfunctions/` 下的云函数（包含 `initCloudDb`），并在控制台将 AI 相关云函数超时时间设为 **60 秒**，同时部署 `wardrobeMatting_Worker` 的定时触发器。
2. **一键初始化数据库**：在云开发控制台测试调用一次 `initCloudDb`，自动创建全部 11 个集合（再按 README 表格设置对应集合权限）。
3. **配置 `aiGateway` 环境变量**：
   - `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope`
   - `ALIYUN_IMAGE_BASE_URL`：你的阿里云异步图生图 HTTPS 接口地址（例如 `https://api.example.com/v1/services/aigc/image2image/image-synthesis`）
   - `ALIYUN_TASK_BASE_URL`：阿里云异步任务查询 HTTPS 根地址（例如 `https://api.example.com/v1/tasks`）
   - `ALIYUN_API_KEY`：你的阿里云 API Key
   - `ALIYUN_IMAGE_MODEL`：所选图生图模型名
   - `ALIYUN_ALPHA_MODE=auto-key`（自动将干净纯色/白底成图抠成透明 PNG，可配 `ALIYUN_ALPHA_TOLERANCE=28`）
   - `ARCAI_HOST` / `ARCAI_VISION_API_KEY` / `ARCAI_VISION_MODEL`：用于预检与衣物属性识别的 OpenAI 兼容视觉端点
   - `AI_GATEWAY_FUNCTION_TIMEOUT_MS=60000`
4. **配置免 Key 天气（可选）**：在 `weatherNow` 设置 `WEATHER_PROVIDER=open-meteo` 及 `OPEN_METEO_BASE_URL`。
5. **自检**：在云开发控制台向 `aiGateway` 发送 `{"action": "envCheck"}`，确认返回 `ok: true` 且 `wardrobeTransparentRoute.provider === "aliyun-dashscope"`。

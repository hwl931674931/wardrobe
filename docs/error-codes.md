# 常见错误码与排障手册 / Error Codes & Troubleshooting

| 错误码 | 所属模块 | 含义 | 排查与修复建议 |
| :--- | :--- | :--- | :--- |
| `AI_GATEWAY_MISSING_ENV_WARDROBE_TRANSPARENT_BASE_URL` | `aiGateway` (FastAPI) | 缺少 `wardrobe-api` 地址 | 在控制台为 `aiGateway` 配置 HTTPS 根地址（不带路径） |
| `AI_GATEWAY_MISSING_ENV_RELAY_SIGNING_SECRET` | `aiGateway` (FastAPI) | 缺少签名密钥 | 在 `aiGateway` 与 `wardrobe-api` 配置相同的 `RELAY_SIGNING_SECRET` |
| `AI_GATEWAY_MISSING_ENV_ARCAI_HOST` | `aiGateway` (Vision) | 缺少视觉推理接口地址 | 配置 HTTPS OpenAI 兼容根地址 `ARCAI_HOST` |
| `AI_GATEWAY_MISSING_ENV_ALIYUN_IMAGE_BASE_URL` | `aiGateway` (Aliyun) | 缺少阿里云图生图接口地址 | 免 API 模式下需配置 `ALIYUN_IMAGE_BASE_URL` 与 `ALIYUN_TASK_BASE_URL` |
| `AI_GATEWAY_MISSING_ENV_ALIYUN_API_KEY` | `aiGateway` (Aliyun) | 缺少阿里云凭据 | 配置 `ALIYUN_API_KEY` 与 `ALIYUN_IMAGE_MODEL` |
| `AI_GATEWAY_NO_TIME_BUDGET` | 运行时预算 | 云函数剩余时间不足 | 在微信云开发控制台将 `aiGateway` 与 `wardrobeMatting_Worker` 超时调至 `60s`，并设 `AI_GATEWAY_FUNCTION_TIMEOUT_MS=60000` |
| `AI_GATEWAY_ARCAI_ALPHA_INVALID` | 透明图校验 | 生成图未通过四角透明校验 | 若使用阿里云直连模式，确认 `ALIYUN_ALPHA_MODE=auto-key` 并适当调整 `ALIYUN_ALPHA_TOLERANCE`（默认 28） |
| `WEATHER_API_KEY_MISSING` / `WEATHER_API_URL_MISSING` | `weatherNow` | 天气接口未配置 | 配置天气接口与密钥，或改为 `WEATHER_PROVIDER=open-meteo` + `OPEN_METEO_BASE_URL` 免 Key 兜底 |
| `REVERSE_GEOCODE_API_URL_MISSING` | `reverseGeocode` | 逆地理编码未配置 | 配置 `GEOCODE_API_URL` 与 `API_KEY` |
| `AUTH_LOGIN_NO_OPENID` | `authLogin` | 无法获取微信 OpenID | 检查微信云环境是否正确初始化且通过小程序端调用 |

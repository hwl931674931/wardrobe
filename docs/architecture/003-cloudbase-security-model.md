# ADR-003：微信云开发零前端密钥安全边界

- **状态**：已采纳（v0.1.0+）
- **日期**：2026-12-25

## 核心原则
1. **前端零密钥**：小程序端绝不持有任何大模型 API Key、天气 Key 或签名密钥，所有外部网络调用统一经云函数 `aiGateway` / `weatherNow` / `reverseGeocode` 中转。
2. **内部调用隔离**：`aiGateway` 对敏感生图与识图分支校验 `wxContext.SOURCE === "scf"`，拒绝小程序前端直调。
3. **短时 HMAC 签名中继**：`aiGateway` 调用 `wardrobe-api` 时签发 300s 有效期的随机 nonce HMAC 令牌，防止重放与未授权调用。
4. **数据库集合权限分层**：个人隐私集合（`user_states`、`wardrobe_items`、`outfit_records`、`travel_plans`）设为「仅创建者可读写」；公共社区与缓存集合（`transfer_*`、`weather_cache`）设为「仅管理端/云函数可读写」。
5. **公开仓库脱敏门禁**：CI 强制执行 `npm run check:public`，阻断任何真实 AppID、云环境 ID、密钥或硬编码上游接口域名合入主干。

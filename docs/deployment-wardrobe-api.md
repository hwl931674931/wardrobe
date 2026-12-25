# 模式 A 部署指南：配套 `wardrobe-api`（Docker Compose + Nginx）

如果你希望获得独立的异步任务队列、精细化配额限流、SSRF 防护与多通道视觉降级，推荐使用模式 A 搭配 [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) 部署。

## 1. 部署 `wardrobe-api`
```bash
git clone https://github.com/hwl931674931/wardrobe-api.git
cd wardrobe-api
cp .env.example .env
# 编辑 .env，填入你的上游 HTTPS 接口地址、API Key 与 openssl rand -hex 32 生成的签名密钥
docker compose up -d --build
```

## 2. 验证服务就绪
```bash
curl -fsS http://127.0.0.1:8000/health
curl -fsS http://127.0.0.1:8000/health/ready
```
确认 `/health/ready` 返回 `ready: true`（不会回显任何密钥明文）。

## 3. 配置 HTTPS 反向代理
使用 Nginx / Caddy 为 `127.0.0.1:8000` 终止 TLS，并将客户端真实 IP 通过 `X-Real-IP` 透传给上游（配置模板见 `wardrobe-api` 仓库的 `docs/nginx-reverse-proxy.conf.example`）。

## 4. 在微信云开发 `aiGateway` 对接
在 `aiGateway` 环境变量配置：
- `WARDROBE_TRANSPARENT_PROVIDER=fastapi`
- `WARDROBE_TRANSPARENT_BASE_URL=https://api.your-domain.com`（不含末尾路径）
- `RELAY_SIGNING_SECRET`（与 `wardrobe-api` 的 `.env` 保持一致）

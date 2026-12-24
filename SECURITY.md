# 安全策略 / Security Policy

## 支持的版本 / Supported Versions

| 版本 / Version | 是否维护 / Supported |
|---|---|
| `main`（最新 / latest） | ✅ |
| `v0.1.x` | ✅ |
| `< v0.1.0` | ❌ |

## 报告漏洞 / Reporting a Vulnerability

**请不要通过公开 Issue 报告安全漏洞。**
**Please do not report security vulnerabilities through public issues.**

请使用 GitHub 私密漏洞报告：仓库页面 → **Security** → **Report a vulnerability**。
Use GitHub private vulnerability reporting: repository → **Security** → **Report a vulnerability**.

报告中请尽量包含 / Please include:
- 受影响的云函数、页面或文件 / affected cloud function, page, or file
- 复现步骤或 PoC / reproduction steps or PoC
- 影响评估（如越权读写他人数据、密钥泄露、绕过内容安全检测）/ impact (e.g. cross-user data access, secret leakage, moderation bypass)

我们会在 7 天内确认收到，并在修复发布后致谢报告者（如你愿意署名）。
We aim to acknowledge reports within 7 days and will credit reporters after a fix is released (if desired).

## 适用范围 / Scope

- 本仓库的小程序端代码与云函数 / Mini Program and cloud function code in this repository
- 与配套服务 [wardrobe-api](https://github.com/hwl931674931/wardrobe-api) 之间的签名鉴权流程 / the signed relay between `aiGateway` and `wardrobe-api`

以下不在范围内 / Out of scope:
- 部署者自身配置失误（如数据库权限设为公开可写、泄露自己的密钥）/ deployer misconfiguration (e.g. public-writable collections, leaked keys)
- 第三方模型或接口服务自身的问题 / issues in third-party model or API providers

## 部署者安全建议 / Hardening Tips for Deployers

- 按 README 设置数据库集合权限，用户数据集合使用「仅创建者可读写」。
- `RELAY_SIGNING_SECRET` 使用足够长的随机值，并定期轮换。
- 所有密钥只配置在云函数环境变量中，不要写入代码或提交到仓库。

# 参与贡献 / Contributing

[中文](#中文) | [English](#english)

<a id="中文"></a>
## 中文

感谢你愿意改进 AI 衣橱！提交前请先阅读以下约定。

### 提交 Issue
- **Bug**：请使用「Bug 反馈」模板，附上基础库版本、复现步骤、云函数日志（**务必删除 API Key、签名密钥、OpenID 等敏感信息**）。
- **功能建议**：请使用「功能建议」模板，说明使用场景。
- **安全漏洞**：**不要**公开提 Issue，请按 [SECURITY.md](./SECURITY.md) 私下报告。

### 提交 Pull Request
1. Fork 本仓库，从 `main` 拉出分支，例如 `fix/weather-cache`、`feat/travel-export`。
2. 本地验证：
   ```bash
   npm run setup
   npm run lint
   npm test
   ```
3. 在微信开发者工具中实际编译，确认改动的页面/云函数可正常工作。
4. 提交信息建议使用 [Conventional Commits](https://www.conventionalcommits.org/)：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`。
5. 一个 PR 只做一件事；涉及 UI 的改动请附截图。

### 代码约定
- 小程序端**禁止**直连外部模型或携带任何密钥，所有外部调用经云函数 `aiGateway` 中转。
- 不要提交真实的 `AppID`、云环境 ID、域名、密钥；配置项请加到 `config/ai.env.example` 并在 README 中说明。
- 新增云函数逻辑时，尽量在 `tools/localdebug/` 补充离线测试并加入 `tools/run-tests.js`。
- 修改与 `wardrobe-api` 的接口契约时，请在 PR 中说明，并同步更新 README 的「配套服务版本兼容」表与 `CHANGELOG.md`。

### 许可与贡献者授权
本项目采用 [AGPL-3.0 + 商业授权](./COMMERCIAL-LICENSE.md) 双许可。为保证双许可可持续，**提交 Pull Request 即表示你同意以下「贡献者授权」条款**：

1. 你确认该贡献由你原创，或你有权以下述方式提交；
2. 你的贡献以 GNU AGPL-3.0 向所有人发布；
3. 你同时授予本项目版权方一项永久、全球、免费、不可撤销的许可，允许其使用、修改、再许可该贡献，包括纳入商业许可版本；
4. 你保留贡献的版权，仍可在其它地方自由使用。

如不同意上述条款，请勿提交代码，可改为提 Issue 描述你的想法。

---

<a id="english"></a>
## English

Thanks for helping improve AI Wardrobe!

### Issues
- **Bugs**: use the *Bug report* template. Include the base library version, reproduction steps, and cloud function logs (**remove API keys, signing secrets, and OpenIDs**).
- **Feature requests**: use the *Feature request* template and describe the use case.
- **Security vulnerabilities**: do **not** open a public issue; follow [SECURITY.md](./SECURITY.md).

### Pull requests
1. Fork the repo and branch from `main`.
2. Verify locally with `npm run setup && npm run lint && npm test`.
3. Compile in WeChat DevTools and confirm the affected pages / cloud functions work.
4. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.
5. Keep each PR focused; attach screenshots for UI changes.

### Code guidelines
- The Mini Program client must never call external model APIs directly or hold secrets; route everything through the `aiGateway` cloud function.
- Never commit real AppIDs, CloudBase env IDs, domains, or keys. Add new settings to `config/ai.env.example` and document them in the README.
- Add offline tests under `tools/localdebug/` and register them in `tools/run-tests.js` where practical.
- Call out any change to the `wardrobe-api` contract in your PR and update the compatibility table and `CHANGELOG.md`.

### License and contributor grant
This project is dual-licensed under [AGPL-3.0 + a commercial license](./COMMERCIAL-LICENSE.md). To keep dual licensing possible, **by submitting a pull request you agree to the following Contributor License Grant**:

1. The contribution is your original work, or you have the right to submit it under these terms.
2. Your contribution is licensed to everyone under the GNU AGPL-3.0.
3. You also grant the copyright holder of this project a perpetual, worldwide, royalty-free, irrevocable license to use, modify, and sublicense your contribution, including in commercially licensed versions.
4. You retain copyright in your contribution and may use it elsewhere.

If you do not agree, please open an issue describing your idea instead of submitting code.

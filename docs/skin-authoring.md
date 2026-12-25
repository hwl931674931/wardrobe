# 自定义皮肤开发指南 / Skin Authoring Guide

AI 衣橱内置 10 套皮肤（位于 `miniprogram/themes/`），新增一套自己的专属皮肤只需 4 步：

1. **新建皮肤文件**：复制 `miniprogram/themes/cream.js` 为 `miniprogram/themes/<your-skin>.js`，填写 `id`、`name`、`englishName`、`swatch`（3 个色点）、`navBar` 与全部 20 个 `tokens`（CSS Custom Properties）。
2. **注册皮肤**：在 `miniprogram/themes/index.js` 中导入并加入 `THEME_LIST`。
3. **自动校验 WCAG AA 对比度**：
   ```bash
   npm test
   ```
   `test-theme-contrast.js` 会自动验证主文案在页面底色、卡片底色与选中胶囊上的对比度均 ≥ `4.5:1`，不达标会直接给出精确比值提示。
4. **设为默认部署皮肤**：
   ```bash
   npm run theme:set -- <your-skin>
   ```
   加 `--lock` 可锁定皮肤并隐藏个人中心的实时换肤卡片。

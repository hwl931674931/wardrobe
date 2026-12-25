# 常见问题 / FAQ

### Q1：没有自己的服务器，能部署这套 AI 衣橱吗？
可以！选择 **模式 B（`WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope`）** 即可免部署 `wardrobe-api`，仅靠微信云开发云函数即可完成透明底衣物入库，每步均严格控制在 60 秒内。详见 [免 API 阿里云部署指南](./deployment-aliyun-serverless.md)。

### Q2：上传衣物提示 `AI_GATEWAY_NO_TIME_BUDGET` 或云函数超时怎么办？
微信云函数默认超时只有 **3 秒**。请在云开发控制台依次把 `aiGateway`、`wardrobeMatting_Worker`、`aiClothParse`、`aiMatchOutfit`、`aiTravelPackingList` 的超时时间手动调至 **60 秒**，并在 `aiGateway` 环境变量中设置 `AI_GATEWAY_FUNCTION_TIMEOUT_MS=60000`。

### Q3：如何给自己的小程序换一套皮肤再部署？
运行 `npm run theme:list` 查看全部 8 套皮肤，再执行 `npm run theme:set -- sage`（可换成 `obsidian` / `sakura` / `denim` / `lavender` / `caramel` / `mono` / `cream`），加 `--lock` 可隐藏个人中心的运行时切换入口。

### Q4：没有购买天行天气 Key，能不能免费获取天气？
可以。在 `weatherNow` 云函数环境变量设置 `WEATHER_PROVIDER=open-meteo` 及 `OPEN_METEO_BASE_URL` 即可启用免 Key 天气适配。

### Q5：如何备份或迁移自己的衣橱数据？
在小程序「个人中心 → 导出衣橱备份」中选择 JSON 或 Excel 兼容 CSV 格式，即可一键复制不含内部敏感字段的完整衣橱清单。

### Q6：如何合法进行商业使用？
本项目采用 **GNU AGPL-3.0 + 商业授权**双许可。若你不希望公开修改后的代码用于商业运营，请参阅 [COMMERCIAL-LICENSE.md](../COMMERCIAL-LICENSE.md) 联系作者获取商业授权。

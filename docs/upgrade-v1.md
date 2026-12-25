# Upgrading to v1.0.0

This guide covers upgrading an existing `v0.1.x` – `v0.4.x` WeChat CloudBase deployment to **`v1.0.0`**.

## Breaking Changes

**None.** All 11 CloudBase database collection schemas, existing wardrobe item fields, and HMAC relay contracts with `wardrobe-api` remain backward-compatible.

## Recommended Upgrade Steps

1. **Pull `v1.0.0` & run local pre-flight checks**:
   ```bash
   git fetch --tags
   git checkout v1.0.0
   npm run setup
   npm run verify:all
   ```
2. **Deploy updated CloudFunctions**:
   - Upload and deploy `aiGateway`, `wardrobeMatting_Worker`, `weatherNow`, `initCloudDb`, and `transfer` (or batch-deploy all 11 using `cloudbaserc.json.example` and `tcb fn deploy --force`).
   - Ensure `aiGateway` and `wardrobeMatting_Worker` timeouts remain at `60s`.
3. **Optional — Enable New v1.0 Capabilities**:
   - **Zero-server Aliyun mode**: set `WARDROBE_TRANSPARENT_PROVIDER=aliyun-dashscope` and configure `ALIYUN_IMAGE_BASE_URL`, `ALIYUN_TASK_BASE_URL`, `ALIYUN_API_KEY`, `ALIYUN_IMAGE_MODEL` in `aiGateway`.
   - **Keyless Open-Meteo weather**: set `WEATHER_PROVIDER=open-meteo` and `OPEN_METEO_BASE_URL` in `weatherNow`.
   - **Choose your default skin**: run `npm run theme:list` and `npm run theme:set -- <id>` (10 WCAG AA verified skins).
4. **Upgrade companion `wardrobe-api` (Mode A only)**:
   - Upgrade `wardrobe-api` to `v1.0.0` to gain `X-Request-ID` tracing, `GET /health/ready`, `python -m app.env_doctor`, and pluggable providers (`openai_compat` / `aliyun_dashscope`).

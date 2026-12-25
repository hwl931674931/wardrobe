# Offline Testing Matrix

All tests under `tools/localdebug/` execute completely offline (no live network calls, no API keys, no real CloudBase environment required) via:

```bash
npm run check:public
npm run doctor
npm run theme:check
npm run lint
npm test
```

## Coverage Map

### 1. CloudFunctions (VM Sandbox with `wx-server-sdk` Mocks)
| CloudFunction | Test Suite(s) |
| :--- | :--- |
| `aiGateway` | `test-gateway-routing.js`, `test-gateway-resume.js`, `test-aliyun-config.js`, `test-aliyun-payload.js`, `test-aliyun-alpha.js`, `test-aliyun-dashscope.js`, `test-aliyun-e2e-flow.js`, `test-warm-budget.js` |
| `wardrobeMatting_Worker` | `test-arcai-worker.js`, `test-ai-stage-report.js` |
| `aiClothParse` | `test-ai-cloth-parse.js` |
| `aiMatchOutfit` | `test-ai-match-outfit.js` |
| `aiTravelPackingList` | `test-ai-travel-packing.js` |
| `aiWeatherRecommendationCheck` | `test-ai-weather-check.js` |
| `authLogin` | `test-auth-login.js` |
| `initCloudDb` | `test-init-cloud-db.js` |
| `weatherNow` | `test-weather-now.js`, `test-open-meteo.js` |
| `reverseGeocode` | `test-reverse-geocode.js` |
| `transfer` | `test-transfer-publish.js`, `test-transfer-feed.js`, `test-transfer-moderation.js` |

### 2. Mini Program Pure-Logic & Theme Modules
- **Themes & Accessibility**: `test-theme-system.js`, `test-theme-contrast.js`, `test-select-theme.js`, `test-theme-token-cli.js`
- **Wardrobe & Outfit Logic**: `test-cpw.js`, `test-wardrobe-filter.js`, `test-wardrobe-classifier.js`, `test-wardrobe-stats.js`, `test-wardrobe-export.js`, `test-outfit-calendar.js`, `test-outfit-scoring.js`, `test-color-harmony.js`, `test-season-router.js`, `test-scene-matcher.js`, `test-canvas-layout.js`, `test-item-title.js`, `test-display-sub-category.js`
- **Home / Weather / Travel / Community**: `test-greeting.js`, `test-weather-advice.js`, `test-travel-packer.js`, `test-travel-weather-map.js`, `test-region-helper.js`, `test-feed-layout.js`, `test-community-sanitizer.js`, `test-profile-metrics.js`, `test-share-card.js`, `test-share-util.js`
- **Storage, Onboarding & Guards**: `test-store-sharding.js`, `test-storage-quota.js`, `test-onboarding.js`, `test-image-guard.js`, `test-error-catalog.js`

### 3. Repository Tooling & Compliance
- `test-doctor.js` (`tools/doctor.js`)
- `test-smoke-check.js` (`tools/smoke-check.js`)
- `test-check-public.js` (`tools/check-public-sanitization.js`)

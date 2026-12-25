# Production Deployment Checklist

Use this checklist before submitting your self-hosted Mini Program for WeChat review.

## 1. Local & Repository Hygiene
- [ ] Replaced `"appid": "touristappid"` in local `project.config.json` with your own Mini Program AppID (do not commit personal AppID to public forks).
- [ ] Configured your CloudBase `envId` in local `miniprogram/envList.js` (or `cloudbaserc.json`).
- [ ] Selected your desired default skin with `npm run theme:set -- <skin-id>` (add `--lock` if you want a fixed brand theme).
- [ ] Ran `npm run verify:all` with 0 failures.

## 2. CloudBase Functions & Timeouts
- [ ] Deployed all **11** CloudFunctions (`authLogin`, `initCloudDb`, `weatherNow`, `reverseGeocode`, `transfer`, `aiGateway`, `wardrobeMatting_Worker`, `aiClothParse`, `aiMatchOutfit`, `aiTravelPackingList`, `aiWeatherRecommendationCheck`).
- [ ] Raised `aiGateway` and `wardrobeMatting_Worker` timeouts to **60s** (`memorySize >= 512MB`).
- [ ] Deployed the timer trigger (`config.json`) for `wardrobeMatting_Worker`.
- [ ] Ran `{"action": "envCheck"}` on `aiGateway` in the CloudBase console and confirmed `missing: []`.

## 3. CloudBase Database & Permissions
- [ ] Invoked `initCloudDb` once so all 11 collections exist.
- [ ] Verified **Creator Read/Write** permissions on `user_states`, `wardrobe_items`, `outfit_records`, `ai_recommendation_records`, `travel_plans`.
- [ ] Verified **Admin / CloudFunction Only** permissions on `weather_cache`, `transfer_posts`, `transfer_post_favorites`, `transfer_post_views`, `transfer_sync_records`, `transfer_post_reports`.

## 4. WeChat MP Admin Console & Compliance
- [ ] Filled out **User Privacy Protection Guidelines** declaring location (`getLocation`), camera/album photo upload, and user profile avatar/nickname usage.
- [ ] Verified community posting runs `msgSecCheck` (v2) and `imgSecCheck` cleanly.
- [ ] If using Mode A (`wardrobe-api`), confirmed HTTPS TLS certificate is valid and `ALLOWED_IMAGE_HOSTS` restricts image downloads to `.tcb.qcloud.la,.myqcloud.com`.

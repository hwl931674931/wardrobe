# Domain Glossary

- **CPW (Cost Per Wear)**: Garment purchase price divided by recorded `wearCount`. Used in wardrobe diagnosis to identify best-value ("signature") garments and idle pieces.
- **Mode A (`fastapi`)**: Transparent garment processing delegated to the companion self-hosted FastAPI service (`wardrobe-api`) using HMAC-signed short-lived relay tokens.
- **Mode B (`aliyun-dashscope`)**: Zero-server transparent garment processing executed directly by `aiGateway` and `wardrobeMatting_Worker` using asynchronous image-to-image submission, polling, and pure-JS border flood-fill alpha matting, keeping every CloudFunction call under 60 seconds.
- **Matting State Machine**: The asynchronous workflow orchestrated by `wardrobeMatting_Worker` (`pending` → `submitted` → `polling` → `alpha_done` → `parsed` / `failed`), resilient to CloudFunction timeouts and cold starts.
- **Relay HMAC Token**: A short-lived (`MAX_TOKEN_TTL`, default 10 min) HMAC-SHA256 signed token containing `user_hash`, `item_id`, `exp`, and single-use `nonce`, shared between `aiGateway` and `wardrobe-api`.
- **Sharded Storage**: Local persistence strategy in `miniprogram/utils/store.js` that splits large arrays (`wardrobeItems`, `outfitRecords`, `aiRecommendationRecords`, `travelPlansCache`, `followedOutfits`) into independent `wx.storage` keys to avoid hitting single-key serialization limits.
- **Theme Token**: One of 20 standardized CSS custom properties (`--bg-page`, `--text-primary`, `--accent`, etc.) defined in each skin under `miniprogram/themes/` and audited for WCAG AA (`>= 4.5:1`) contrast.
- **Follow Outfit（「跟着穿」）**: Bookmarking a community outfit into `transfer_sync_records` without copying foreign items into the user's personal `wardrobe_items` collection.

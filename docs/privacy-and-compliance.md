# Privacy, Data Flow & Compliance Guide

Because AI Wardrobe is self-hosted inside the operator's own WeChat CloudBase environment, **the deployer is the data controller**.

## Data Storage Boundaries

| Data Type | Storage Location | Access Control |
| :--- | :--- | :--- |
| Garment photos & transparent PNGs | Deployer's WeChat Cloud Storage | Scoped per user OpenID path |
| Wardrobe items, outfits, travel plans, profile | Deployer's CloudBase Database | Creator read/write only |
| Local UI state & active theme | User's WeChat client sharded storage | Device-local (`wx.storage`), volatile keys stripped |
| Community posts, likes, follows, reports | Deployer's CloudBase Database | CloudFunction-only write access (`transfer`) |

## Outbound Third-Party Processing

1. **Garment Cutout & Attribute Parsing**:
   - Mode A (`fastapi`): Sends signed temporary Cloud Storage URLs to deployer's `wardrobe-api`, which forwards downscaled/source images to the configured image/vision model provider.
   - Mode B (`aliyun-dashscope`): Sends source image URL from `aiGateway` directly to the configured HTTPS async image-to-image endpoint and parses garment attributes via the configured vision model.
2. **Weather & Reverse Geocoding**:
   - Sends city name or latitude/longitude to the deployer's configured weather/geocode provider (or keyless Open-Meteo when configured).
3. **WeChat Content Safety**:
   - All community post titles, captions, and `cloud://` cover images are verified via WeChat `security.msgSecCheck` (v2) and `security.imgSecCheck` before publication.

## Mandatory Pre-Launch Declaration

WeChat requires Mini Programs declaring `scope.userLocation` and `requiredPrivateInfos: ["getLocation"]` to publish an accurate **User Privacy Protection Guideline** in the WeChat MP Admin Console covering location, photo selection/camera, and nickname/avatar usage.

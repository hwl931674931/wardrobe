# CloudBase CLI Batch Deployment Guide

For contributors or operators who prefer deploying all 11 WeChat CloudBase CloudFunctions from the terminal instead of clicking each directory in WeChat DevTools, this repository ships [`cloudbaserc.json.example`](../cloudbaserc.json.example).

## Prerequisites

1. Node.js `>= 18`
2. CloudBase CLI installed globally:
   ```bash
   npm install -g @cloudbase/cli
   tcb login
   ```
3. A WeChat CloudBase environment ID (`envId`), kept strictly local and never committed to Git.

## Quick Setup

1. Copy the template locally (note: `cloudbaserc.json` is ignored or should stay untracked):
   ```bash
   cp cloudbaserc.json.example cloudbaserc.json
   ```
2. Replace `"your-cloudbase-env-id"` in `cloudbaserc.json` with your own CloudBase environment ID.
3. Deploy all 11 CloudFunctions with their recommended timeout and memory limits:
   ```bash
   tcb fn deploy --force
   ```
4. Configure environment variables for `aiGateway`, `weatherNow`, and `reverseGeocode` in the CloudBase console using `config/ai.env.example` as reference.
5. Invoke `initCloudDb` once from the CloudBase console to idempotently create all 11 database collections.

## Recommended Timeouts

| Function | Timeout | Memory | Notes |
| :--- | :---: | :---: | :--- |
| `aiGateway` | 60s | 512MB | Must be 60s for Aliyun serverless / FastAPI relay |
| `wardrobeMatting_Worker` | 60s | 512MB | Async matting state-machine worker |
| `aiMatchOutfit` | 45s | 256MB | Multi-item outfit reasoning |
| `aiTravelPackingList` | 35s | 256MB | Multi-day travel outfit & packing planner |
| `aiWeatherRecommendationCheck` | 35s | 256MB | Daily weather thermal suitability check |
| `aiClothParse` | 30s | 256MB | Garment metadata parser |
| `transfer` / `initCloudDb` | 20s | 256MB | Community feed & DB bootstrap |
| `weatherNow` / `reverseGeocode` / `authLogin` | 10–15s | 256MB | Low-latency utility functions |

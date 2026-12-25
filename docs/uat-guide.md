# Automated Simulated-Click UAT Guide

In addition to the 84 offline Node test suites (`npm run verify:all`), this repository provides a reusable **WeChat DevTools simulated-click UAT script** ([tools/uat/run-smoke-uat.js](../tools/uat/run-smoke-uat.js)) that exercises real WXML DOM taps across all 5 primary tabs and 3 Profile subpages while capturing runtime exceptions and `console.error` events.

## Prerequisites

1. WeChat DevTools installed and logged in locally with **Service Port** enabled (`Settings → Security → Service Port: ON`).
2. A local Mini Program `AppID` in your uncommitted `project.config.json` (WeChat DevTools `auto` rejects `"touristappid"`).
3. `miniprogram-automator` installed (either globally or in a scratch folder pointed to by `AUTOMATOR_MODULE`).

## Running UAT

1. Launch WeChat DevTools automation port on a local checkout:
   ```bash
   cli auto --project /path/to/wardrobe --auto-port 9420
   ```
2. Run the UAT script:
   ```bash
   UAT_WS_ENDPOINT=ws://127.0.0.1:9420 node tools/uat/run-smoke-uat.js
   ```

## What Is Verified

- **Home**: greeting, weather SVG icon, onboarding dismiss, real scene pill `.tap()`, live share card query params (`?scene=date`).
- **Wardrobe**: category chip `.tap()`, CPW diagnosis drawer open/close.
- **Travel**: day card `.tap()` switching.
- **Inspiration**: feed tab `.tap()` switching.
- **Profile & Subpages**: all 10 skin swatch cards rendered, live Dark Mode (`obsidian`) switching, **System & Storage Self-Diagnostics** modal (`6` live checks), and navigation through `profile-records`, `profile-favorites`, and `profile-travel`.
- **Zero-Error Gate**: fails automatically if any uncaught `exception` or `console.error` occurs.

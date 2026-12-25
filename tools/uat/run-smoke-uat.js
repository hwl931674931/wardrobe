#!/usr/bin/env node
// Reusable simulated-click UAT runner for WeChat DevTools (miniprogram-automator).
// Connects to an already-launched WeChat DevTools automation port (default ws://127.0.0.1:9420).
// Usage:
//   UAT_WS_ENDPOINT=ws://127.0.0.1:9420 node tools/uat/run-smoke-uat.js
"use strict";

const endpoint = process.env.UAT_WS_ENDPOINT || "ws://127.0.0.1:9420";
const automatorPath = process.env.AUTOMATOR_MODULE || "miniprogram-automator";

let automator;
try {
  automator = require(automatorPath);
} catch (error) {
  console.error(
    `Missing dependency "${automatorPath}". Install miniprogram-automator in a scratch dir or pass AUTOMATOR_MODULE=/path/to/miniprogram-automator.`
  );
  process.exit(2);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectWithRetry(wsEndpoint, retries = 20) {
  for (let i = 0; i < retries; i += 1) {
    try {
      return await automator.connect({ wsEndpoint });
    } catch (_) {
      await sleep(1500);
    }
  }
  throw new Error(`Unable to connect to WeChat DevTools at ${wsEndpoint}`);
}

async function main() {
  const miniProgram = await connectWithRetry(endpoint);
  const exceptions = [];
  const consoleErrors = [];
  const results = [];

  miniProgram.on("exception", (err) => exceptions.push(String(err && (err.message || err))));
  miniProgram.on("console", (msg) => {
    if (msg && msg.type === "error") consoleErrors.push(String(msg.text || ""));
  });

  function check(name, pass, detail) {
    results.push({ name, pass: Boolean(pass), detail: String(detail || "") });
    console.log(`${pass ? "PASS" : "FAIL"} | ${name} | ${detail || ""}`);
  }

  try {
    await sleep(2500);
    await miniProgram.mockWxMethod("showModal", { confirm: false, cancel: true });
    await miniProgram.mockWxMethod("showActionSheet", { tapIndex: 0 });
    await miniProgram.mockWxMethod("setClipboardData", { errMsg: "setClipboardData:ok" });

    await miniProgram.evaluate(() => {
      const app = getApp();
      if (app && app.globalData && app.globalData.state) {
        const st = app.globalData.state;
        st.auth = Object.assign({}, st.auth, { isLoggedIn: true, openId: "uat-simulated-user" });
        st.userProfile = Object.assign({}, st.userProfile, { nickname: "UAT用户", height: 168, weight: 54 });
      }
      if (app) app.requireLoginAction = async () => true;
    });

    // 1. Home
    let page = await miniProgram.currentPage();
    let data = await page.data();
    if (data.showOnboardingMask) {
      await page.callMethod("onOnboardingSkip");
      await sleep(300);
      data = await page.data();
    }
    check("home:render", Boolean(data.greetingLabel && data.weatherIconSvg && data.scenes && data.scenes.length === 4),
      `greeting="${data.greetingLabel}"`);
    const scenePills = await page.$$(".pill-grid-item");
    if (scenePills.length >= 2) {
      await scenePills[1].tap();
      await sleep(400);
    }
    const homeAfter = await page.data();
    check("home:tap-scene", homeAfter.selectedScene === "date", `scene=${homeAfter.selectedScene}`);
    const homeShare = await page.callMethod("onShareAppMessage");
    check("home:share-card", Boolean(homeShare && homeShare.path && homeShare.path.includes("scene=date")),
      `path=${homeShare && homeShare.path}`);

    // 2. Wardrobe
    await miniProgram.switchTab("/pages/wardrobe/index");
    await sleep(1000);
    page = await miniProgram.currentPage();
    const chips = await page.$$(".wardrobe-chip");
    if (chips.length >= 2) await chips[1].tap();
    await sleep(350);
    const wCat = await page.data();
    check("wardrobe:tap-category", wCat.currentCategory === "tops", `category=${wCat.currentCategory}`);
    if (chips.length >= 1) await chips[0].tap();
    const analyzeEl = await page.$(".spotlight-link");
    if (analyzeEl) await analyzeEl.tap();
    await sleep(400);
    const wDiag = await page.data();
    check("wardrobe:diagnosis-sheet", wDiag.showDiagnosisSheet === true, `open=${wDiag.showDiagnosisSheet}`);
    await page.callMethod("onCloseDiagnosisSheet");

    // 3. Travel
    await miniProgram.switchTab("/pages/travel/index");
    await sleep(1000);
    page = await miniProgram.currentPage();
    const dayCards = await page.$$(".day-card");
    if (dayCards.length >= 2) await dayCards[1].tap();
    await sleep(350);
    const tDay = await page.data();
    check("travel:tap-day", String(tDay.currentDay) === "2", `day=${tDay.currentDay}`);

    // 4. Inspiration
    await miniProgram.switchTab("/pages/inspiration/index");
    await sleep(1000);
    page = await miniProgram.currentPage();
    const feedTabs = await page.$$(".feed-tab");
    if (feedTabs.length >= 3) await feedTabs[2].tap();
    await sleep(400);
    const iTab = await page.data();
    check("inspiration:tap-tab", iTab.currentTab === "trending", `tab=${iTab.currentTab}`);

    // 5. Profile (10 skins + backup + diagnostics + 3 subpages)
    await miniProgram.switchTab("/pages/profile/index");
    await sleep(1000);
    page = await miniProgram.currentPage();
    const swatches = await page.$$(".theme-swatch-item");
    check("profile:10-skins", swatches.length === 10, `swatches=${swatches.length}`);
    await swatches[2].tap();
    await sleep(300);
    const pObs = await page.data();
    await swatches[0].tap();
    await sleep(300);
    check("profile:live-theme-switch", pObs.themeId === "obsidian" && pObs.isDarkTheme === true, `dark=${pObs.isDarkTheme}`);

    await page.callMethod("onOpenDiagnosticsTap");
    await sleep(350);
    const pDiag = await page.data();
    check("profile:diagnostics-sheet",
      pDiag.showDiagnosticsSheet === true && pDiag.diagnosticsReport && pDiag.diagnosticsReport.rows.length === 6,
      `rows=${pDiag.diagnosticsReport && pDiag.diagnosticsReport.rows.length}`);
    await page.callMethod("onCloseDiagnosticsSheet");

    for (const sub of [
      "/pages/profile-records/index",
      "/pages/profile-favorites/index",
      "/pages/profile-travel/index"
    ]) {
      await miniProgram.navigateTo(sub);
      await sleep(700);
      const sp = await miniProgram.currentPage();
      const sd = await sp.data();
      check(`subpage:${sub.split("/")[2]}`, Boolean(sd && sd.themeStyle), `theme=${sd && sd.themeId}`);
      await miniProgram.navigateBack();
      await sleep(350);
    }

    const failed = results.filter((r) => !r.pass);
    console.log(`\nUAT Summary: ${results.length - failed.length}/${results.length} passed | exceptions=${exceptions.length} | consoleErrors=${consoleErrors.length}`);
    if (failed.length || exceptions.length || consoleErrors.length) {
      process.exitCode = 1;
    }
  } finally {
    await miniProgram.close();
  }
}

main().catch((err) => {
  console.error("UAT_ERROR:", err);
  process.exit(1);
});

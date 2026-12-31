"use strict";

function toPositiveNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function toWearCount(item) {
  const n = Number(item && (item.wearCount || item.wornCount || 0));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function buildCpwLeaderboard(wardrobeItems, options) {
  const opts = options && typeof options === "object" ? options : {};
  const targetCpw = Math.max(5, Number(opts.targetCpw) || 30);
  const items = (Array.isArray(wardrobeItems) ? wardrobeItems : []).filter(
    (x) => x && !x.sold
  );

  const priced = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const price = toPositiveNumber(item.price || item.cost || item.purchasePrice);
    if (price <= 0) continue;
    const wears = toWearCount(item);
    const cpw = wears > 0 ? Math.round((price / wears) * 10) / 10 : Math.round(price * 10) / 10;
    const targetWears = Math.ceil(price / targetCpw);
    const wearsToBreakEven = Math.max(0, targetWears - wears);
    priced.push({
      id: String(item.id || ""),
      title: String(item.title || item.subCategory || "单品"),
      price: Math.round(price),
      wearCount: wears,
      cpw,
      wearsToBreakEven
    });
  }

  if (!priced.length) {
    return {
      ready: false,
      pricedCount: 0,
      avgCpw: 0,
      champions: [],
      alerts: [],
      headlineLabel: "",
      summaryText: ""
    };
  }

  const champions = priced
    .filter((x) => x.wearCount >= 3)
    .sort((a, b) => a.cpw - b.cpw || b.wearCount - a.wearCount)
    .slice(0, 3);

  const alerts = priced
    .filter((x) => (x.price >= 200 && x.wearCount <= 1) || x.cpw >= targetCpw * 5)
    .sort((a, b) => b.cpw - a.cpw)
    .slice(0, 3);

  const totalCost = priced.reduce((s, x) => s + x.price, 0);
  const totalWears = priced.reduce((s, x) => s + x.wearCount, 0);
  const avgCpw = totalWears > 0 ? Math.round((totalCost / totalWears) * 10) / 10 : Math.round(totalCost / priced.length);

  const parts = [];
  if (champions.length) {
    parts.push(`省钱冠军「${champions[0].title}」¥${champions[0].cpw}/次`);
  }
  if (alerts.length) {
    parts.push(`待激活「${alerts[0].title}」（再穿 ${alerts[0].wearsToBreakEven} 次达标 ¥${targetCpw}/次）`);
  }
  if (!parts.length) {
    parts.push(`已录价 ${priced.length} 件单品，整体均次穿着成本 ¥${avgCpw}`);
  }

  const headlineLabel = champions.length ? `均次 ¥${avgCpw}` : `${priced.length} 件已录价`;

  return {
    ready: true,
    pricedCount: priced.length,
    avgCpw,
    champions,
    alerts,
    headlineLabel,
    summaryText: parts.join("；")
  };
}

module.exports = {
  buildCpwLeaderboard
};

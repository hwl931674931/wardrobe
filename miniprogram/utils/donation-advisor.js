"use strict";

const NEUTRAL_RE = /(黑|白|灰|米|杏|卡其|棕|驼|藏蓝|牛仔)/i;
const WARM_DONATE_RE = /(羽绒|棉服|大衣|毛衣|卫衣|保暖|抓绒|外套)/i;

function parsePrice(item) {
  const val = Number(item && (item.price || item.cost || item.purchasePrice || 0));
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function parseWearCount(item) {
  const val = Number(item && (item.wearCount || item.wornCount || 0));
  return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
}

function classifyDeclutterItem(item) {
  const price = parsePrice(item);
  const wears = parseWearCount(item);
  const text = [item.title, item.subCategory, item.color, item.brand, item.material]
    .filter(Boolean)
    .join(" ");

  // High original price or branded barely-worn items -> resale recovery
  if ((price >= 300 && wears <= 2) || (Boolean(item.brand) && price >= 200 && wears <= 1)) {
    const recovery = Math.round(price * (wears === 0 ? 0.55 : 0.4));
    return {
      action: "resale",
      label: "二手回血",
      estimatedRecoveryYuan: recovery,
      reason: `原价 ¥${Math.round(price)} 仅穿 ${wears} 次，挂闲置约可回血 ¥${recovery}`
    };
  }

  // Neutral versatile items with 0 wears -> try restyling before giving away
  if (NEUTRAL_RE.test(text) && wears === 0 && price < 300) {
    return {
      action: "restyle",
      label: "再搭一次",
      estimatedRecoveryYuan: 0,
      reason: "基础百搭色但尚未激活，建议先配现有单品试穿一周"
    };
  }

  // Good-condition coats/basics with low resale value -> donate
  const warmNote = WARM_DONATE_RE.test(text) ? "保暖实用，捐赠公益需求度高" : "流转给需要的人，腾出衣橱呼吸空间";
  return {
    action: "donate",
    label: "公益捐赠",
    estimatedRecoveryYuan: 0,
    reason: warmNote
  };
}

function buildDeclutterPlan(wardrobeItems, options) {
  const list = Array.isArray(wardrobeItems) ? wardrobeItems.filter(Boolean) : [];
  const opts = options && typeof options === "object" ? options : {};
  const maxWearThreshold = Number.isFinite(Number(opts.maxWearThreshold))
    ? Math.max(0, Number(opts.maxWearThreshold))
    : 1;

  const candidates = list.filter((item) => {
    if (item.sold || item.favorite) return false;
    if (item.status === "idle" || item.isIdle) return true;
    return parseWearCount(item) <= maxWearThreshold;
  });

  if (!candidates.length) {
    return {
      candidateCount: 0,
      resaleCount: 0,
      donateCount: 0,
      restyleCount: 0,
      estimatedRecoveryYuan: 0,
      topCandidates: [],
      summaryText: "衣橱周转率很健康，暂无需断舍离的闲置单品"
    };
  }

  let resaleCount = 0;
  let donateCount = 0;
  let restyleCount = 0;
  let estimatedRecoveryYuan = 0;

  const triaged = candidates.map((item) => {
    const decision = classifyDeclutterItem(item);
    if (decision.action === "resale") {
      resaleCount += 1;
      estimatedRecoveryYuan += decision.estimatedRecoveryYuan;
    } else if (decision.action === "donate") {
      donateCount += 1;
    } else {
      restyleCount += 1;
    }
    return {
      id: String(item.id || ""),
      title: String(item.title || item.subCategory || "闲置单品"),
      action: decision.action,
      label: decision.label,
      estimatedRecoveryYuan: decision.estimatedRecoveryYuan,
      reason: decision.reason
    };
  });

  const priorityOrder = { resale: 0, donate: 1, restyle: 2 };
  const topCandidates = triaged
    .slice()
    .sort((a, b) => {
      const diff = priorityOrder[a.action] - priorityOrder[b.action];
      if (diff !== 0) return diff;
      return b.estimatedRecoveryYuan - a.estimatedRecoveryYuan;
    })
    .slice(0, 4);

  const recoveryPart = estimatedRecoveryYuan > 0 ? `，二手预计可回血 ¥${estimatedRecoveryYuan}` : "";
  const summaryText = `发现 ${candidates.length} 件待流转单品：二手回血 ${resaleCount} 件 / 公益捐赠 ${donateCount} 件 / 再搭激活 ${restyleCount} 件${recoveryPart}`;

  return {
    candidateCount: candidates.length,
    resaleCount,
    donateCount,
    restyleCount,
    estimatedRecoveryYuan,
    topCandidates,
    summaryText
  };
}

module.exports = {
  classifyDeclutterItem,
  buildDeclutterPlan
};

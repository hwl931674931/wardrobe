const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const MAX_ITEMS = 20;

function getOptionalModel() {
  return String(process.env.WARDROBE_MODEL || "").trim();
}

function serializeError(error) {
  if (!error) {
    return {
      message: "",
      errMsg: "",
      errCode: "",
      stack: ""
    };
  }

  return {
    message: error.message || "",
    errMsg: error.errMsg || "",
    errCode: error.errCode || error.code || "",
    stack: error.stack || ""
  };
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function truncateText(value, maxLength = 120) {
  const text = normalizeText(value);
  if (!text || text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength)}...`;
}

function getRequiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`AI_TRAVEL_PACKING_LIST_MISSING_ENV_${name}`);
  }

  return value;
}

function extractJsonObject(text) {
  const rawText = normalizeText(text);
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const normalized = fenceMatch ? fenceMatch[1].trim() : rawText;
  const start = normalized.indexOf("{");
  const end = normalized.lastIndexOf("}");

  if (start < 0 || end < start) {
    throw new Error("AI_TRAVEL_PACKING_LIST_NO_JSON");
  }

  return JSON.parse(normalized.slice(start, end + 1));
}

function normalizePackingItem(item, index = 0) {
  if (typeof item === "string") {
    const label = truncateText(item, 30);
    return label
      ? {
          label,
          reason: ""
        }
      : null;
  }

  const label = truncateText(item && item.label, 30) || truncateText(item && item.name, 30);
  if (!label) {
    return null;
  }

  return {
    label,
    reason: truncateText(item && item.reason, 60),
    priority: normalizeText(item && item.priority) || `${index + 1}`
  };
}

function normalizePackingItems(items) {
  const seenMap = {};
  return (Array.isArray(items) ? items : [])
    .map(normalizePackingItem)
    .filter(Boolean)
    .filter((item) => {
      const key = normalizeText(item.label).toLowerCase();
      if (!key || seenMap[key]) {
        return false;
      }
      seenMap[key] = true;
      return true;
    })
    .slice(0, MAX_ITEMS);
}

function normalizeTripDays(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      label: normalizeText(item && item.label),
      date: normalizeText(item && item.date),
      weather: truncateText(item && item.weather, 50)
    }))
    .filter((item) => item.label || item.date || item.weather)
    .slice(0, 14);
}

function normalizeSelectedOutfits(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      dayLabel: normalizeText(item && item.dayLabel),
      items: (Array.isArray(item && item.items) ? item.items : [])
        .map((entry) => truncateText(entry, 24))
        .filter(Boolean)
        .slice(0, 4)
    }))
    .filter((item) => item.dayLabel || item.items.length)
    .slice(0, 14);
}

function buildPrompt(event) {
  const currentCity = normalizeText(event.currentCity) || "当前所在城市未知";
  const currentWeather = truncateText(event.currentWeather, 80) || "当前天气未知";
  const destinationCity = normalizeText(event.destinationCity) || "目的地未知";
  const startDate = normalizeText(event.destinationStartDate);
  const endDate = normalizeText(event.destinationEndDate);
  const destinationWeatherSummary =
    truncateText(event.destinationWeatherSummary, 100) || "目的地天气概况未知";
  const tripDays = normalizeTripDays(event.tripDays);
  const selectedOutfits = normalizeSelectedOutfits(event.selectedOutfits);
  const existingPackingItems = normalizePackingItems(event.existingPackingItems);

  const dayLines = tripDays.length
    ? tripDays.map((item, index) =>
        `${index + 1}. ${item.label || `Day ${index + 1}`} | ${item.date || "日期未知"} | ${item.weather || "天气未知"}`
      )
    : ["No daily weather details available."];

  const outfitLines = selectedOutfits.length
    ? selectedOutfits.map((item, index) => {
        const dayLabel = item.dayLabel || `Day ${index + 1}`;
        return `${dayLabel} 套装 already handled separately: ${item.items.join(" / ")}`;
      })
    : ["No selected outfits."];

  const existingLines = existingPackingItems.length
    ? existingPackingItems.map((item) => `${item.label}${item.reason ? `（${item.reason}）` : ""}`)
    : ["暂无现有行李项"];

  const promptLines = [
    "You are generating a travel packing checklist for a mini program.",
    "Return exactly one valid JSON object and nothing else.",
    "",
    "Goal:",
    "Generate only the supplemental items the traveler should still pack.",
    "Selected outfits are already chosen by the user and will be added to the checklist separately as entries like Day 1 套装.",
    "Use the selected outfits as context, but do not output any day-bundle entries and do not repeat the outfit names as standalone packing items unless an extra duplicate is genuinely needed.",
    "",
    "Decision policy:",
    "1. Prioritize destination weather, trip length, and day-to-day conditions.",
    "2. Use selected outfits to infer missing support items, such as layering pieces, underwear, socks, sleepwear, rain protection, or shoe-related needs.",
    "3. Respect existing packing items and avoid duplicates or near-duplicates.",
    "4. Prefer concise, high-signal packing items over broad or obvious advice.",
    "",
    "Rules:",
    "1. Output only concrete packable item names, not advice or reminders.",
    "2. Do not output Day 1 套装, Day 2 套装, or similar bundle entries.",
    "3. Do not output styling tips, itinerary suggestions, or generic life advice.",
    "4. Keep the list practical and concise. Usually 6 to 12 supplemental items is enough unless the trip clearly needs more.",
    "5. Keep each reason short, specific, and practical.",
    "6. The values of label, reason, and summary must be written in Simplified Chinese.",
    "7. If weather data is incomplete, make a conservative recommendation without mentioning missing data.",
    "",
    "Output schema:",
    '{"packingItems":[{"label":"物品名称","reason":"简短原因"}],"summary":"一句中文总结"}',
    "",
    "[Current Location]",
    currentCity,
    "",
    "[Current Weather]",
    currentWeather,
    "",
    "[Destination]",
    destinationCity,
    "",
    "[Trip Dates]",
    `${startDate || "未知"} to ${endDate || "未知"}`,
    "",
    "[Destination Weather Summary]",
    destinationWeatherSummary,
    "",
    "[Daily Weather]",
    ...dayLines,
    "",
    "[Selected Outfit Bundles Already Added Separately]",
    ...outfitLines,
    "",
    "[Existing Packing Items]",
    ...existingLines
  ];

  return promptLines.join("\n");
}

async function generatePackingList(event) {
  const model = getOptionalModel();
  const gatewayResult = await cloud.callFunction({
    name: "aiGateway",
    data: {
      action: "chat",
      purpose: "travel-packing",
      ...(model ? { model } : {}),
      timeoutMs: 40000,
      temperature: 0.3,
      max_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: buildPrompt(event)
        }
      ]
    }
  });

  const payload = gatewayResult.result || {};
  if (payload.error) {
    throw new Error(payload.errorMessage || payload.error || "AI_TRAVEL_PACKING_LIST_GATEWAY_ERROR");
  }

  const content = String(payload.content || "").trim();
  if (!content) {
    throw new Error("AI_TRAVEL_PACKING_LIST_EMPTY_RESPONSE");
  }

  const result = extractJsonObject(content);
  const packingItems = normalizePackingItems(result && result.packingItems);

  return {
    packingItems,
    summary: truncateText(result && result.summary, 100),
    model: payload.model || model || ""
  };
}

exports.main = async (event = {}) => {
  try {
    return await generatePackingList(event);
  } catch (error) {
    console.error("[aiTravelPackingList] failed", serializeError(error));
    return {
      error: error.message || "AI_TRAVEL_PACKING_LIST_FAILED",
      errorMessage: error.message || "",
      details: serializeError(error)
    };
  }
};

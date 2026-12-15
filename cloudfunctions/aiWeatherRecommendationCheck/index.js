const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const PROVIDER_DASHSCOPE = "dashscope";
const MAX_CLOTHES = 12;
const MAX_TEXT_LENGTH = 60;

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

function truncateText(value, maxLength = MAX_TEXT_LENGTH) {
  const text = normalizeText(value);
  if (!text || text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength)}...`;
}

function normalizeStringList(value, limit = 4) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => truncateText(item, 20))
    .filter(Boolean)
    .slice(0, limit);
}

function normalizeBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }

  const normalized = normalizeText(value).toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
}

function isDebugEnabled(event) {
  return (
    event &&
    (event.debug === true ||
      event.debugAi === true ||
      normalizeText(process.env.WARDROBE_WEATHER_CHECK_DEBUG).toLowerCase() === "true")
  );
}

function getRequiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  if (!value) {
    throw new Error(`AI_WEATHER_RECOMMENDATION_CHECK_MISSING_ENV_${name}`);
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
    throw new Error("AI_WEATHER_RECOMMENDATION_CHECK_NO_JSON");
  }

  return JSON.parse(normalized.slice(start, end + 1));
}

function normalizeResult(result) {
  const source = result || {};
  return {
    hasRecommendation: normalizeBoolean(source.hasRecommendation),
    reason: normalizeText(source.reason) || "\u6682\u65e0\u63a8\u8350",
    matchedItems: normalizeStringList(source.matchedItems, 4),
    suggestion: truncateText(source.suggestion || "", 40)
  };
}

function normalizeWeather(event) {
  return {
    weather: normalizeText(event.weather) || "\u6674",
    temperature: normalizeText(event.temperature || event.temp) || "",
    lowest: normalizeText(event.lowest) || "",
    highest: normalizeText(event.highest) || ""
  };
}

function normalizeClothes(event) {
  return (Array.isArray(event.clothes) ? event.clothes : [])
    .map((item) => {
      const title = truncateText(item && item.title, 24);
      const category = truncateText(item && item.category, 12);
      const season = normalizeStringList(item && item.season, 3);
      const temperature = normalizeStringList(item && item.temperature, 2);
      const styles = normalizeStringList(item && item.styles, 3);
      const occasions = normalizeStringList(item && item.occasions, 3);
      const thickness = truncateText(item && item.thickness, 8);
      const material = truncateText(item && item.material, 12);
      const description = truncateText(item && item.description, MAX_TEXT_LENGTH);

      if (!title && !description) {
        return null;
      }

      const score =
        (title ? 3 : 0) +
        (category ? 2 : 0) +
        (season.length ? 2 : 0) +
        (temperature.length ? 2 : 0) +
        (thickness ? 1 : 0) +
        (description ? 1 : 0);

      return {
        title: title || description.slice(0, 20),
        category,
        season,
        temperature,
        styles,
        occasions,
        thickness,
        material,
        description,
        score
      };
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_CLOTHES)
    .map((item) => {
      const nextItem = Object.assign({}, item);
      delete nextItem.score;
      return nextItem;
    });
}

function buildWardrobeSummary(clothes) {
  const summary = {
    tops: 0,
    bottoms: 0,
    dresses: 0,
    outers: 0,
    shoes: 0,
    others: 0
  };

  (Array.isArray(clothes) ? clothes : []).forEach((item) => {
    const category = normalizeText(item && item.category);
    if (category === "上衣") {
      summary.tops += 1;
    } else if (category === "下装") {
      summary.bottoms += 1;
    } else if (category === "裙装") {
      summary.dresses += 1;
    } else if (category === "外套") {
      summary.outers += 1;
    } else if (category === "鞋子") {
      summary.shoes += 1;
    } else {
      summary.others += 1;
    }
  });

  summary.hasBaseOutfit = summary.dresses > 0 || (summary.tops > 0 && summary.bottoms > 0);
  return summary;
}

function buildPrompt(weatherInfo, clothes) {
  const wardrobeSummary = buildWardrobeSummary(clothes);
  const wardrobeLines = clothes.map((item, index) => {
    const parts = [
      item.title,
      item.category ? `\u7c7b\u76ee:${item.category}` : "",
      item.season.length ? `\u5b63\u8282:${item.season.join("/")}` : "",
      item.temperature.length ? `\u6c14\u6e29:${item.temperature.join("/")}` : "",
      item.styles.length ? `\u98ce\u683c:${item.styles.join("/")}` : "",
      item.occasions.length ? `\u573a\u5408:${item.occasions.join("/")}` : "",
      item.thickness ? `\u539a\u5ea6:${item.thickness}` : "",
      item.material ? `\u6750\u8d28:${item.material}` : "",
      item.description ? `\u63cf\u8ff0:${item.description}` : ""
    ].filter(Boolean);

    return `${index + 1}. ${parts.join("; ")}`;
  });

  return [
    "\u4f60\u662f\u8863\u6a71\u5929\u6c14\u9002\u914d\u68c0\u6d4b\u52a9\u624b\uff0c\u53ea\u8f93\u51fa JSON\u3002",
    "\u4efb\u52a1\uff1a\u5224\u65ad\u7528\u6237\u8863\u6a71\u662f\u5426\u5b58\u5728\u6ee1\u8db3\u5f53\u524d\u5929\u6c14\u7684\u53ef\u7a7f\u57fa\u7840\u7a7f\u642d\u3002",
    "\u89c4\u5219\uff1a",
    "1. \u53ea\u5728\u786e\u5b9e\u80fd\u51d1\u51fa\u9002\u5408\u5f53\u524d\u5929\u6c14\u7684\u57fa\u7840\u7a7f\u642d\u65f6\u624d\u8fd4\u56de true\u3002",
    "2. \u82e5\u81f3\u5c11\u6709 1 \u4ef6\u9002\u5408\u5f53\u524d\u5929\u6c14\u7684\u88d9\u88c5\uff0c\u901a\u5e38\u53ef\u89c6\u4e3a\u5177\u5907\u57fa\u7840\u7a7f\u642d\uff0c\u53ef\u8fd4\u56de true\u3002",
    "3. \u82e5\u81f3\u5c11\u6709 1 \u4ef6\u4e0a\u8863\u548c 1 \u4ef6\u4e0b\u88c5\u53ef\u5f62\u6210\u57fa\u7840\u642d\u914d\uff0c\u4e14\u660e\u663e\u4e0d\u53cd\u5b63\u4e0d\u53cd\u6e29\uff0c\u53ef\u8fd4\u56de true\u3002",
    "4. \u978b\u5b50\u3001\u5916\u5957\u3001\u914d\u9970\u7f3a\u5931\u4e0d\u80fd\u5355\u72ec\u4f5c\u4e3a\u8fd4\u56de false \u7684\u7406\u7531\u3002",
    "5. \u53ea\u6709\u5728\u6240\u6709\u5019\u9009\u5355\u54c1\u90fd\u660e\u663e\u4e0d\u9002\u5408\u5f53\u524d\u5929\u6c14\uff0c\u6216\u65e0\u6cd5\u7ec4\u6210\u57fa\u7840\u7a7f\u642d\u65f6\uff0c\u624d\u8fd4\u56de false\u3002",
    "6. \u53ea\u9700\u5224\u65ad\u662f\u5426\u80fd\u63a8\u8350\uff0c\u4e0d\u9700\u751f\u6210\u5b8c\u6574\u642d\u914d\u3002",
    "\u8f93\u51fa\u683c\u5f0f\uff1a",
    '{"hasRecommendation":true,"reason":"\u4e00\u53e5\u4e2d\u6587\u539f\u56e0","matchedItems":["\u5355\u54c1A","\u5355\u54c1B"],"suggestion":"\u7b80\u77ed\u5efa\u8bae"}',
    `\u5929\u6c14:${weatherInfo.weather}`,
    `\u5f53\u524d\u6e29\u5ea6:${weatherInfo.temperature || "\u672a\u77e5"}`,
    `\u6700\u4f4e\u6e29:${weatherInfo.lowest || "\u672a\u77e5"}`,
    `\u6700\u9ad8\u6e29:${weatherInfo.highest || "\u672a\u77e5"}`,
    `\u8863\u6a71\u7ed3\u6784\u6458\u8981:\u4e0a\u8863 ${wardrobeSummary.tops} / \u4e0b\u88c5 ${wardrobeSummary.bottoms} / \u88d9\u88c5 ${wardrobeSummary.dresses} / \u5916\u5957 ${wardrobeSummary.outers} / \u978b\u5b50 ${wardrobeSummary.shoes} / \u5176\u4ed6 ${wardrobeSummary.others}`,
    `\u662f\u5426\u5b58\u5728\u57fa\u7840\u7a7f\u642d\u5019\u9009:${wardrobeSummary.hasBaseOutfit ? "\u662f" : "\u5426"}`,
    "\u8863\u6a71:",
    ...wardrobeLines
  ].join("\n");
}

async function detectWithDashScope(prompt, options = {}) {
  const model = getOptionalModel();

  const gatewayResult = await cloud.callFunction({
    name: "aiGateway",
    data: {
      action: "chat",
      purpose: "weather-check",
      ...(model ? { model } : {}),
      timeoutMs: 25000,
      temperature: 0.1,
      max_tokens: 180,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: prompt
        }
      ]
    }
  });

  const payload = gatewayResult.result || {};
  if (payload.error) {
    throw new Error(payload.errorMessage || payload.error || "AI_WEATHER_RECOMMENDATION_CHECK_GATEWAY_ERROR");
  }

  const content = String(payload.content || "").trim();
  if (!content) {
    throw new Error("AI_WEATHER_RECOMMENDATION_CHECK_EMPTY_RESPONSE");
  }

  const result = normalizeResult(extractJsonObject(content));
  if (options.debug) {
    result._debug = {
      provider: PROVIDER_DASHSCOPE,
      model: payload.model || model || "",
      rawContent: content
    };
  }

  return result;
}

async function detectWeatherRecommendation(event) {
  const weatherInfo = normalizeWeather(event);
  const clothes = normalizeClothes(event);
  const wardrobeSummary = buildWardrobeSummary(clothes);

  if (!clothes.length) {
    return {
      hasRecommendation: false,
      reason: "\u8863\u6a71\u4e2d\u6682\u65f6\u65e0\u53ef\u68c0\u6d4b\u8863\u7269",
      matchedItems: [],
      suggestion: "\u5148\u5f55\u5165\u51e0\u4ef6\u5e38\u7a7f\u5355\u54c1"
    };
  }

  if (!wardrobeSummary.hasBaseOutfit) {
    return {
      hasRecommendation: false,
      reason: "\u5f53\u524d\u5019\u9009\u5355\u54c1\u8fd8\u4e0d\u8db3\u4ee5\u7ec4\u6210\u57fa\u7840\u7a7f\u642d",
      matchedItems: [],
      suggestion: "\u8865\u5145\u4e0a\u8863\u4e0e\u4e0b\u88c5\uff0c\u6216\u5f55\u5165\u53ef\u5355\u7a7f\u7684\u88d9\u88c5"
    };
  }

  const prompt = buildPrompt(weatherInfo, clothes);
  const debug = isDebugEnabled(event);
  return detectWithDashScope(prompt, { debug });
}

exports.main = async (event = {}) => {
  try {
    return await detectWeatherRecommendation(event);
  } catch (error) {
    console.error("[aiWeatherRecommendationCheck] failed", serializeError(error));
    return {
      error: error.message || "AI_WEATHER_RECOMMENDATION_CHECK_FAILED",
      errorMessage: error.message || "",
      details: serializeError(error)
    };
  }
};

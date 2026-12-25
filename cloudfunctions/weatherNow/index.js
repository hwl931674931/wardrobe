const https = require("https");
const crypto = require("crypto");
const cloud = require("wx-server-sdk");

const WEATHER_API_URL = String(process.env.WEATHER_API_URL || "").trim();
const WEATHER_CACHE_COLLECTION = "weather_cache";
const WEATHER_CACHE_TIMEZONE_OFFSET_MS = 8 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 4000;
const DEFAULT_CITY = "\u4e0a\u6d77";
const DIRECT_CONTROLLED_CITY_MAP = {
  "\u5317\u4eac": "\u5317\u4eac",
  "\u5317\u4eac\u5e02": "\u5317\u4eac",
  "\u4e0a\u6d77": "\u4e0a\u6d77",
  "\u4e0a\u6d77\u5e02": "\u4e0a\u6d77",
  "\u5929\u6d25": "\u5929\u6d25",
  "\u5929\u6d25\u5e02": "\u5929\u6d25",
  "\u91cd\u5e86": "\u91cd\u5e86",
  "\u91cd\u5e86\u5e02": "\u91cd\u5e86"
};

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
let ensureCollectionPromise = null;

function logInfo() {}

function logWarn(scope, extra = {}) {
  console.warn(`[weatherNow] ${scope}`, extra);
}

function maskText(value, left = 4, right = 2) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  if (text.length <= left + right) {
    return text;
  }

  return `${text.slice(0, left)}***${text.slice(-right)}`;
}

function summarizePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return {
      type: typeof payload
    };
  }

  return {
    city: normalizeText(payload.city),
    province: normalizeText(payload.province),
    weather: normalizeText(payload.weather),
    temperature: normalizeText(payload.temperature),
    listCount: Array.isArray(payload.list) ? payload.list.length : 0,
    fetchedAt: normalizeText(payload.fetchedAt)
  };
}

function requestJson(url) {
  return new Promise((resolve, reject) => {
    logInfo("remote request start", {
      url: String(url || "").replace(/key=[^&]+/, `key=${maskText(process.env.API_KEY)}`)
    });

    const request = https.get(url, (response) => {
      let rawData = "";

      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        rawData += chunk;
      });
      response.on("end", () => {
        try {
          const parsed = JSON.parse(rawData || "{}");
          logInfo("remote request success", {
            statusCode: Number(response.statusCode || 0),
            code: parsed && parsed.code,
            msg: parsed && parsed.msg,
            hasResult: !!(parsed && parsed.result)
          });
          resolve(parsed);
        } catch (error) {
          logWarn("remote request invalid json", {
            statusCode: Number(response.statusCode || 0),
            rawDataPreview: String(rawData || "").slice(0, 240)
          });
          reject(new Error(`WEATHER_RESPONSE_INVALID_JSON:${error.message}`));
        }
      });
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      logWarn("remote request timeout", {
        timeoutMs: REQUEST_TIMEOUT_MS
      });
      request.destroy(new Error("WEATHER_REQUEST_TIMEOUT"));
    });

    request.on("error", (error) => {
      logWarn("remote request error", {
        message: error.message || "",
        errMsg: error.errMsg || ""
      });
      reject(error);
    });
  });
}

function normalizeTemperature(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "--";
  }

  return text.indexOf("\u2103") >= 0 ? text.replace("\u2103", "\u00b0C") : text;
}

function normalizeTips(value) {
  const text = String(value || "").trim();
  return (
    text ||
    "\u5929\u6c14\u6570\u636e\u5df2\u66f4\u65b0\uff0c\u51fa\u95e8\u524d\u8bb0\u5f97\u770b\u4e00\u773c\u4f53\u611f\u6e29\u5ea6\u3002"
  );
}

function normalizeText(value) {
  return String(value || "").trim();
}

function pickTextValue(source, keys = []) {
  for (let index = 0; index < keys.length; index += 1) {
    const nextValue = normalizeText(source && source[keys[index]]);
    if (nextValue) {
      return nextValue;
    }
  }

  return "";
}

function toNumber(value) {
  const matched = String(value || "").match(/-?\d+(\.\d+)?/);
  return matched ? Number(matched[0]) : 0;
}

function resolveAirQualityLabel(source = {}) {
  const directLabel = pickTextValue(source, ["airQuality", "quality", "airquality", "air_quality", "aqiinfo"]);
  if (directLabel) {
    return directLabel;
  }

  const aqiValue = toNumber(pickTextValue(source, ["aqi"]));
  if (!aqiValue) {
    return "";
  }

  if (aqiValue <= 50) {
    return "\u4f18";
  }
  if (aqiValue <= 100) {
    return "\u826f";
  }
  if (aqiValue <= 150) {
    return "\u8f7b\u5ea6\u6c61\u67d3";
  }
  if (aqiValue <= 200) {
    return "\u4e2d\u5ea6\u6c61\u67d3";
  }
  if (aqiValue <= 300) {
    return "\u91cd\u5ea6\u6c61\u67d3";
  }

  return "\u4e25\u91cd\u6c61\u67d3";
}

function resolveApparentTemperature(source = {}) {
  const temperature = pickTextValue(source, [
    "feelslike",
    "feelsLike",
    "apparent",
    "apparentTemperature",
    "realfeel",
    "bodytemp",
    "bodyTemp",
    "real",
    "temp",
    "highest",
    "high"
  ]);

  return normalizeTemperature(temperature);
}

function resolveDressingIndex(source = {}) {
  const directValue = pickTextValue(source, [
    "dressing",
    "dress",
    "cloth",
    "clothing",
    "dressIndex",
    "dressingIndex"
  ]);
  if (directValue) {
    return directValue;
  }

  const tips = normalizeTips(source && source.tips);
  const tipsMatch = tips.match(/[\u4e00-\u9fa5]{2,8}/);
  if (tipsMatch) {
    return tipsMatch[0];
  }

  const temperatureValue = toNumber(resolveApparentTemperature(source));
  if (temperatureValue <= 5) {
    return "\u5bd2\u51b7";
  }
  if (temperatureValue <= 12) {
    return "\u504f\u51b7";
  }
  if (temperatureValue <= 22) {
    return "\u8212\u9002";
  }
  if (temperatureValue <= 28) {
    return "\u8f7b\u8584";
  }

  return "\u6e05\u51c9";
}

function padNumber(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function normalizeDate(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  const normalized = text.replace(/\./g, "-").replace(/\//g, "-");
  const fullMatch = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (fullMatch) {
    return `${fullMatch[1]}-${padNumber(Number(fullMatch[2]))}-${padNumber(Number(fullMatch[3]))}`;
  }

  const partialMatch = normalized.match(/^(\d{1,2})-(\d{1,2})$/);
  if (partialMatch) {
    const year = new Date().getFullYear();
    return `${year}-${padNumber(Number(partialMatch[1]))}-${padNumber(Number(partialMatch[2]))}`;
  }

  return text;
}

function stripWeatherCitySuffix(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  if (Object.prototype.hasOwnProperty.call(DIRECT_CONTROLLED_CITY_MAP, text)) {
    return DIRECT_CONTROLLED_CITY_MAP[text];
  }

  return text
    .replace(/特别行政区$/, "")
    .replace(/维吾尔自治区$/, "")
    .replace(/回族自治区$/, "")
    .replace(/壮族自治区$/, "")
    .replace(/自治区$/, "")
    .replace(/自治州$/, "")
    .replace(/地区$/, "")
    .replace(/盟$/, "")
    .replace(/市$/, "")
    .trim();
}

function normalizeWeatherCityName(value) {
  return stripWeatherCitySuffix(value) || DEFAULT_CITY;
}

function getWeatherMode(event = {}) {
  return String(event.type || "").trim().toLowerCase() === "forecast" ? "forecast" : "current";
}

function normalizeWeatherResult(result = {}, fallbackCity) {
  const city = String(result.area || result.city || fallbackCity || DEFAULT_CITY).trim();
  const weather = String(result.weather || result.wea || "").trim();
  const temperature = normalizeTemperature(result.real || result.temp || result.highest);

  if (!city || !weather) {
    throw new Error("WEATHER_RESULT_INCOMPLETE");
  }

  return {
    city,
    province: String(result.province || "").trim(),
    weather,
    temperature,
    apparentTemperature: resolveApparentTemperature(result),
    airQuality: resolveAirQualityLabel(result),
    dressingIndex: resolveDressingIndex(result),
    aqi: pickTextValue(result, ["aqi"]),
    tips: normalizeTips(result.tips),
    wind: [result.wind, result.windsc].filter(Boolean).join(" "),
    fetchedAt: String(result.time || result.date || "").trim()
  };
}

function getForecastList(result = {}) {
  if (Array.isArray(result.list) && result.list.length) {
    return result.list;
  }

  if (Array.isArray(result.newslist) && result.newslist.length) {
    return result.newslist;
  }

  if (Array.isArray(result.data) && result.data.length) {
    return result.data;
  }

  if ((result.date || result.day) && (result.weather || result.wea)) {
    return [result];
  }

  return [];
}

function normalizeForecastItem(item = {}, fallbackCity, fallbackProvince) {
  const weather = String(item.weather || item.wea || "").trim();
  const date = String(item.date || item.day || "").trim();
  const temperature = normalizeTemperature(
    item.real || item.temp || item.highest || item.high || item.temphigh || item.temp_max
  );

  if (!date || !weather) {
    return null;
  }

  return {
    city: String(item.area || item.city || fallbackCity || DEFAULT_CITY).trim(),
    province: String(item.province || fallbackProvince || "").trim(),
    date: normalizeDate(date),
    week: String(item.week || "").trim(),
    weather,
    highest: normalizeTemperature(item.highest || item.high || item.temphigh || item.temp_max),
    lowest: normalizeTemperature(item.lowest || item.low || item.templow || item.temp_min),
    temperature,
    apparentTemperature: resolveApparentTemperature(item),
    airQuality: resolveAirQualityLabel(item),
    dressingIndex: resolveDressingIndex(item),
    aqi: pickTextValue(item, ["aqi"]),
    tips: normalizeTips(item.tips),
    wind: [item.wind, item.windsc].filter(Boolean).join(" "),
    fetchedAt: String(item.time || item.date || "").trim()
  };
}

function normalizeForecastResult(result = {}, fallbackCity) {
  const city = String(result.area || result.city || fallbackCity || DEFAULT_CITY).trim();
  const province = String(result.province || "").trim();
  const list = getForecastList(result)
    .map((item) => normalizeForecastItem(item, city, province))
    .filter(Boolean);

  if (!city || !list.length) {
    throw new Error("WEATHER_FORECAST_RESULT_INCOMPLETE");
  }

  return {
    city,
    province,
    list,
    tips: normalizeTips(result.tips),
    fetchedAt: String(result.time || result.date || "").trim()
  };
}

function enrichWeatherPayload(mode, payload) {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  if (mode === "forecast") {
    return Object.assign({}, payload, {
      list: (Array.isArray(payload.list) ? payload.list : []).map((item) =>
        Object.assign({}, item, {
          apparentTemperature: item.apparentTemperature || resolveApparentTemperature(item),
          airQuality: item.airQuality || resolveAirQualityLabel(item),
          dressingIndex: item.dressingIndex || resolveDressingIndex(item),
          aqi: item.aqi || pickTextValue(item, ["aqi"])
        })
      )
    });
  }

  return Object.assign({}, payload, {
    apparentTemperature: payload.apparentTemperature || resolveApparentTemperature(payload),
    airQuality: payload.airQuality || resolveAirQualityLabel(payload),
    dressingIndex: payload.dressingIndex || resolveDressingIndex(payload),
    aqi: payload.aqi || pickTextValue(payload, ["aqi"])
  });
}

function normalizeCacheKey(value) {
  return normalizeWeatherCityName(value).toLowerCase() || DEFAULT_CITY;
}

function getWeatherCacheDateKey(timestamp = Date.now()) {
  const shiftedDate = new Date(timestamp + WEATHER_CACHE_TIMEZONE_OFFSET_MS);
  return shiftedDate.toISOString().slice(0, 10);
}

function getWeatherCacheExpireAt(timestamp = Date.now()) {
  const shiftedTime = timestamp + WEATHER_CACHE_TIMEZONE_OFFSET_MS;
  const shiftedDate = new Date(shiftedTime);
  shiftedDate.setUTCHours(0, 0, 0, 0);
  return shiftedDate.getTime() - WEATHER_CACHE_TIMEZONE_OFFSET_MS + 24 * 60 * 60 * 1000;
}

function getWeatherCacheTtlMs(timestamp = Date.now()) {
  return Math.max(0, getWeatherCacheExpireAt(timestamp) - timestamp);
}

function getCacheDocId(mode, key, dateKey = getWeatherCacheDateKey()) {
  return `weather-cache:${crypto
    .createHash("sha1")
    .update(`${mode}:${normalizeCacheKey(key)}:${dateKey}`)
    .digest("hex")}`;
}

async function ensureWeatherCacheCollection() {
  if (ensureCollectionPromise) {
    return ensureCollectionPromise;
  }

  ensureCollectionPromise = (async () => {
    if (typeof db.createCollection !== "function") {
      logInfo("collection create skipped", {
        collection: WEATHER_CACHE_COLLECTION,
        reason: "createCollection unavailable"
      });
      return;
    }

    try {
      await db.createCollection(WEATHER_CACHE_COLLECTION);
      logInfo("collection created", {
        collection: WEATHER_CACHE_COLLECTION
      });
    } catch (error) {
      const message = String((error && (error.errMsg || error.message)) || "").toLowerCase();
      if (
        message.indexOf("already exists") < 0 &&
        message.indexOf("collection already exists") < 0 &&
        message.indexOf("resource already exists") < 0
      ) {
        logWarn("collection create failed", {
          collection: WEATHER_CACHE_COLLECTION,
          message: error.message || "",
          errMsg: error.errMsg || ""
        });
        throw error;
      }

      logInfo("collection already exists", {
        collection: WEATHER_CACHE_COLLECTION
      });
    }
  })().catch((error) => {
    ensureCollectionPromise = null;
    throw error;
  });

  return ensureCollectionPromise;
}

async function getWeatherCache(mode, key) {
  const cacheKey = normalizeCacheKey(key);
  const dateKey = getWeatherCacheDateKey();
  const docId = getCacheDocId(mode, cacheKey, dateKey);

  try {
    logInfo("cache read start", {
      mode,
      key: normalizeText(key),
      cacheKey,
      dateKey,
      docId
    });
    await ensureWeatherCacheCollection();
    const response = await db.collection(WEATHER_CACHE_COLLECTION).doc(docId).get();
    const record = response && response.data;
    if (!record || !record.payload) {
      logInfo("cache miss", {
        mode,
        cacheKey,
        dateKey,
        docId,
        reason: "empty"
      });
      return null;
    }

    if (Number(record.expireAt) <= Date.now()) {
      logInfo("cache miss", {
        mode,
        cacheKey,
        dateKey,
        docId,
        reason: "expired",
        expireAt: record.expireAt || 0
      });
      return null;
    }

    logInfo("cache hit", {
      mode,
      cacheKey,
      dateKey,
      docId,
      city: String((record.payload && record.payload.city) || "").trim()
    });
    return enrichWeatherPayload(mode, record.payload);
  } catch (error) {
    logWarn("cache read failed", {
      mode,
      cacheKey,
      dateKey,
      docId,
      message: error.message || "",
      errMsg: error.errMsg || ""
    });
    return null;
  }
}

async function saveWeatherCache(mode, key, payload) {
  const cacheKey = normalizeCacheKey(key);
  const now = Date.now();
  const dateKey = getWeatherCacheDateKey(now);
  const docId = getCacheDocId(mode, cacheKey, dateKey);
  const expireAt = getWeatherCacheExpireAt(now);
  const data = {
    mode,
    key: cacheKey,
    dateKey,
    city: String((payload && payload.city) || "").trim(),
    payload,
    expireAt,
    updatedAt: db.serverDate()
  };

  try {
    logInfo("cache save start", {
      mode,
      key: normalizeText(key),
      cacheKey,
      dateKey,
      docId,
      city: data.city,
      expireAt
    });
    await ensureWeatherCacheCollection();
    await db.collection(WEATHER_CACHE_COLLECTION).doc(docId).set({
      data
    });
  } catch (error) {
    logWarn("cache save failed", {
      mode,
      cacheKey,
      dateKey,
      docId,
      city: data.city,
      message: error.message || "",
      errMsg: error.errMsg || ""
    });
    return false;
  }

  logInfo("cache saved", {
    mode,
    cacheKey,
    dateKey,
    docId,
    city: data.city,
    expireAt
  });
  return true;
}

async function saveWeatherCacheAliases(mode, queryValue, payload) {
  const aliases = Array.from(
    new Set([
      normalizeCacheKey(queryValue),
      normalizeCacheKey(payload && payload.city),
      normalizeCacheKey(payload && payload.province && payload.city ? `${payload.province}-${payload.city}` : "")
    ].filter(Boolean))
  );

  logInfo("cache aliases start", {
    mode,
    queryValue: normalizeText(queryValue),
    aliases,
    payload: summarizePayload(payload)
  });
  const results = await Promise.all(aliases.map((key) => saveWeatherCache(mode, key, payload)));
  const successCount = results.filter(Boolean).length;
  logInfo("cache aliases saved", {
    mode,
    aliases,
    successCount
  });
  if (successCount !== aliases.length) {
    logWarn("cache aliases partial failure", {
      mode,
      aliases,
      successCount,
      failureCount: aliases.length - successCount
    });
  }
}

function getQuerySource(event = {}, wxContext = {}) {
  if (String(event.city || "").trim()) {
    return "event.city";
  }

  if (String(event.ip || "").trim()) {
    return "event.ip";
  }

  if (String(wxContext.CLIENTIP || "").trim()) {
    return "wxContext.CLIENTIP";
  }

  return "default";
}

exports.main = async (event = {}) => {
  const mode = getWeatherMode(event);
  const weatherProvider = String(process.env.WEATHER_PROVIDER || "default").trim().toLowerCase();
  if (weatherProvider === "open-meteo") {
    const openMeteo = require("./providers/open-meteo");
    const openMeteoUrl = openMeteo.buildOpenMeteoForecastUrl(
      process.env.OPEN_METEO_BASE_URL,
      event.latitude,
      event.longitude,
      mode === "forecast" ? 7 : 1
    );
    const cityLabel = normalizeWeatherCityName(event.city) || DEFAULT_CITY;
    const cached = await getWeatherCache(mode, cityLabel);
    if (cached) {
      return Object.assign({}, cached, { cacheHit: true, cacheTtlMs: getWeatherCacheTtlMs() });
    }
    const rawPayload = await requestJson(openMeteoUrl);
    const normalized =
      mode === "forecast"
        ? openMeteo.normalizeOpenMeteoForecast(rawPayload, cityLabel)
        : openMeteo.normalizeOpenMeteoCurrent(rawPayload, cityLabel);
    await saveWeatherCacheAliases(mode, cityLabel, normalized);
    return Object.assign({}, normalized, { cacheHit: false, cacheTtlMs: getWeatherCacheTtlMs() });
  }

  const apiKey = String(process.env.API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("WEATHER_API_KEY_MISSING");
  }

  const wxContext = cloud.getWXContext();
  const querySource = getQuerySource(event, wxContext);
  const rawQueryValue = String(event.city || event.ip || wxContext.CLIENTIP || DEFAULT_CITY).trim() || DEFAULT_CITY;
  const queryValue = querySource === "event.city" ? normalizeWeatherCityName(rawQueryValue) : rawQueryValue;
  const requestType = mode === "forecast" ? "7" : "1";
  const cacheKey = normalizeCacheKey(queryValue);

  logInfo("invocation context", {
    env: wxContext.ENV || cloud.DYNAMIC_CURRENT_ENV || "",
    source: querySource,
    openid: maskText(wxContext.OPENID),
    appid: maskText(wxContext.APPID),
    unionid: maskText(wxContext.UNIONID),
    clientIp: maskText(wxContext.CLIENTIP, 3, 2),
    event: {
      city: normalizeText(event.city),
      ip: maskText(event.ip, 3, 2),
      type: normalizeText(event.type)
    }
  });
  logInfo("request start", {
    mode,
    querySource,
    queryValue,
    cacheKey,
    requestType
  });

  const cachedPayload = await getWeatherCache(mode, queryValue);
  if (cachedPayload) {
    logInfo("request served from cache", {
      mode,
      querySource,
      queryValue,
      cacheKey,
      city: cachedPayload.city || ""
    });
    return Object.assign({}, cachedPayload, {
      cacheHit: true,
      cacheTtlMs: getWeatherCacheTtlMs()
    });
  }

  const weatherApiUrl = String(process.env.WEATHER_API_URL || WEATHER_API_URL || "").trim();
  if (!weatherApiUrl) {
    throw new Error("WEATHER_API_URL_MISSING");
  }
  const url = `${weatherApiUrl}?${new URLSearchParams({
    key: apiKey,
    city: queryValue,
    type: requestType
  }).toString()}`;

  const payload = await requestJson(url);
  if (Number(payload.code) !== 200 || !payload.result) {
    logWarn("tianapi request failed", {
      mode,
      querySource,
      queryValue,
      code: payload.code || "",
      msg: payload.msg || ""
    });
    throw new Error(payload.msg || `WEATHER_API_ERROR_${payload.code || "UNKNOWN"}`);
  }

  const normalizedPayload =
    mode === "forecast"
      ? normalizeForecastResult(payload.result, queryValue)
      : normalizeWeatherResult(payload.result, queryValue);

  logInfo("payload normalized", {
    mode,
    queryValue,
    summary: summarizePayload(normalizedPayload)
  });

  await saveWeatherCacheAliases(mode, queryValue, normalizedPayload);

  logInfo("request served from remote", {
    mode,
    querySource,
    queryValue,
    cacheKey,
    resolvedCity: normalizedPayload.city,
    cacheHit: false
  });

  return Object.assign({}, normalizedPayload, {
    cacheHit: false,
    cacheTtlMs: getWeatherCacheTtlMs()
  });
};

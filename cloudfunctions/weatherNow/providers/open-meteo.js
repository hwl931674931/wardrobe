"use strict";

const { URL } = require("url");

// Pure WMO weather interpretation code mapping for Open-Meteo keyless weather fallback.
const WMO_WEATHER_LABELS = {
  0: "晴",
  1: "晴间多云",
  2: "多云",
  3: "阴",
  45: "雾",
  48: "冻雾",
  51: "毛毛雨",
  53: "小雨",
  55: "中雨",
  56: "冻毛毛雨",
  57: "冻雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  66: "小冻雨",
  67: "大冻雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  77: "米雪",
  80: "阵雨",
  81: "中阵雨",
  82: "强阵雨",
  85: "阵雪",
  86: "大阵雪",
  95: "雷阵雨",
  96: "雷阵雨伴冰雹",
  99: "强雷阵雨伴冰雹"
};

function mapWmoCodeToLabel(code) {
  const numeric = Number(code);
  if (!Number.isFinite(numeric)) return "多云";
  return WMO_WEATHER_LABELS[numeric] || "多云";
}

function parseHttpsEndpoint(raw, envName) {
  const value = String(raw || "").trim();
  if (!value) {
    throw new Error(`WEATHER_MISSING_ENV_${envName}`);
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch (_) {
    throw new Error(`WEATHER_INVALID_ENV_${envName}`);
  }
  if (parsed.protocol !== "https:" || !parsed.hostname) {
    throw new Error(`WEATHER_INVALID_ENV_${envName}`);
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}`;
}

function formatTemp(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  return `${Math.round(n)}℃`;
}

function normalizeOpenMeteoCurrent(payload, cityName) {
  const current = (payload && payload.current) || {};
  const daily = (payload && payload.daily) || {};
  const lowArr = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  const highArr = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const codeArr = Array.isArray(daily.weather_code) ? daily.weather_code : [];
  const dateArr = Array.isArray(daily.time) ? daily.time : [];

  const weatherCode = current.weather_code !== undefined ? current.weather_code : codeArr[0];
  const weather = mapWmoCodeToLabel(weatherCode);
  const realTemp = formatTemp(current.temperature_2m);
  const lowest = formatTemp(lowArr[0] !== undefined ? lowArr[0] : current.temperature_2m);
  const highest = formatTemp(highArr[0] !== undefined ? highArr[0] : current.temperature_2m);

  return {
    city: String(cityName || "").trim() || "本地",
    date: String(dateArr[0] || "").slice(0, 10),
    weather,
    real: realTemp,
    lowest,
    highest,
    humidity: Number.isFinite(Number(current.relative_humidity_2m))
      ? `${Math.round(Number(current.relative_humidity_2m))}%`
      : "",
    windsc: Number.isFinite(Number(current.wind_speed_10m))
      ? `${Math.round(Number(current.wind_speed_10m))}km/h`
      : "",
    provider: "open-meteo"
  };
}

function normalizeOpenMeteoForecast(payload, cityName) {
  const daily = (payload && payload.daily) || {};
  const dates = Array.isArray(daily.time) ? daily.time : [];
  const lows = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  const highs = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const codes = Array.isArray(daily.weather_code) ? daily.weather_code : [];

  const list = dates.map((date, idx) => ({
    date: String(date || "").slice(0, 10),
    weather: mapWmoCodeToLabel(codes[idx]),
    lowest: formatTemp(lows[idx]),
    highest: formatTemp(highs[idx])
  }));

  return {
    city: String(cityName || "").trim() || "本地",
    list,
    provider: "open-meteo"
  };
}

function buildOpenMeteoForecastUrl(baseUrl, latitude, longitude, days = 7) {
  const safeBase = parseHttpsEndpoint(baseUrl, "OPEN_METEO_BASE_URL");
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("WEATHER_INVALID_COORDINATES");
  }
  const forecastDays = Math.max(1, Math.min(16, Math.round(Number(days) || 7)));
  const qs = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: String(forecastDays)
  });
  return `${safeBase}?${qs.toString()}`;
}

module.exports = {
  WMO_WEATHER_LABELS,
  mapWmoCodeToLabel,
  parseHttpsEndpoint,
  normalizeOpenMeteoCurrent,
  normalizeOpenMeteoForecast,
  buildOpenMeteoForecastUrl
};

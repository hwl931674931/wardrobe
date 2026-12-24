const https = require("https");
const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const GEOCODE_API_URL = String(process.env.GEOCODE_API_URL || "").trim();
const REQUEST_TIMEOUT_MS = 4000;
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

function normalizeText(value) {
  return String(value || "").trim();
}

function toNumber(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : NaN;
}

function requestJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      let rawData = "";

      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        rawData += chunk;
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(rawData || "{}"));
        } catch (error) {
          reject(new Error(`REVERSE_GEOCODE_INVALID_JSON:${error.message}`));
        }
      });
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error("REVERSE_GEOCODE_TIMEOUT"));
    });

    request.on("error", reject);
  });
}

function normalizeRegionText(value) {
  const text = normalizeText(value);
  if (!text || text === "\u5e02\u8f96\u533a") {
    return "";
  }
  return text;
}

function stripWeatherCitySuffix(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }

  if (Object.prototype.hasOwnProperty.call(DIRECT_CONTROLLED_CITY_MAP, text)) {
    return DIRECT_CONTROLLED_CITY_MAP[text];
  }

  return text
    .replace(/\u7279\u522b\u884c\u653f\u533a$/, "")
    .replace(/\u7ef4\u543e\u5c14\u81ea\u6cbb\u533a$/, "")
    .replace(/\u56de\u65cf\u81ea\u6cbb\u533a$/, "")
    .replace(/\u58ee\u65cf\u81ea\u6cbb\u533a$/, "")
    .replace(/\u81ea\u6cbb\u533a$/, "")
    .replace(/\u81ea\u6cbb\u5dde$/, "")
    .replace(/\u5730\u533a$/, "")
    .replace(/\u76df$/, "")
    .replace(/\u5e02$/, "")
    .trim();
}

function isDirectControlledCity(value) {
  return Object.prototype.hasOwnProperty.call(DIRECT_CONTROLLED_CITY_MAP, normalizeText(value));
}

function pickProvince(result = {}) {
  return normalizeRegionText(result.province);
}

function pickDistrict(result = {}) {
  return normalizeRegionText(result.district || result.area || result.county);
}

function pickCity(result = {}) {
  const city = normalizeRegionText(result.city);
  const district = pickDistrict(result);
  const province = pickProvince(result);

  return city || district || province || "";
}

function pickWeatherCity(result = {}) {
  const province = pickProvince(result);
  const city = normalizeRegionText(result.city);
  const district = pickDistrict(result);

  if (isDirectControlledCity(province)) {
    return stripWeatherCitySuffix(province);
  }

  if (isDirectControlledCity(city)) {
    return stripWeatherCitySuffix(city);
  }

  if (city) {
    return stripWeatherCitySuffix(city);
  }

  if (district && !/\u533a$/.test(district)) {
    return stripWeatherCitySuffix(district);
  }

  return stripWeatherCitySuffix(province);
}

exports.main = async (event = {}) => {
  try {
    const apiKey = normalizeText(process.env.API_KEY);
    if (!apiKey) {
      throw new Error("REVERSE_GEOCODE_API_KEY_MISSING");
    }

    const latitude = toNumber(event.latitude);
    const longitude = toNumber(event.longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new Error("REVERSE_GEOCODE_INVALID_COORDINATES");
    }

    const geocodeApiUrl = normalizeText(process.env.GEOCODE_API_URL || GEOCODE_API_URL);
    if (!geocodeApiUrl) {
      throw new Error("REVERSE_GEOCODE_API_URL_MISSING");
    }

    const url = `${geocodeApiUrl}?${new URLSearchParams({
      key: apiKey,
      lat: String(latitude),
      lng: String(longitude),
      type: "gps"
    }).toString()}`;
    const payload = await requestJson(url);

    if (Number(payload.code) !== 200 || !payload.result) {
      throw new Error(payload.msg || `REVERSE_GEOCODE_API_ERROR_${payload.code || "UNKNOWN"}`);
    }

    const result = payload.result;
    const city = pickCity(result);
    if (!city) {
      throw new Error("REVERSE_GEOCODE_NO_CITY");
    }

    const weatherCity = pickWeatherCity(result) || stripWeatherCitySuffix(city);
    if (!weatherCity) {
      throw new Error("REVERSE_GEOCODE_NO_WEATHER_CITY");
    }

    return {
      city,
      weatherCity,
      province: pickProvince(result),
      district: pickDistrict(result),
      formattedAddress: normalizeText(result.address),
      latitude,
      longitude,
      source: "tianapi-geoconvert"
    };
  } catch (error) {
    return {
      error: error.message || "REVERSE_GEOCODE_FAILED",
      errorMessage: error.message || ""
    };
  }
};

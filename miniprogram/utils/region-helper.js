// Pure Chinese administrative region and travel date formatting helpers extracted from pages/travel.
"use strict";

const DEFAULT_REGION = ["上海市", "上海市", "黄浦区"];

function padNumber(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function toDate(dateString) {
  return new Date(`${dateString}T00:00:00`);
}

function formatDateLabel(dateString) {
  const current = toDate(dateString);
  if (Number.isNaN(current.getTime())) {
    return String(dateString || "");
  }

  return `${padNumber(current.getMonth() + 1)}.${padNumber(current.getDate())}`;
}

function isCountyLevelName(name) {
  const text = String(name || "").trim();
  if (!text || text === "市辖区") {
    return false;
  }

  if (/区$/.test(text) && !/林区$/.test(text)) {
    return false;
  }

  return /(县|自治县|旗|自治旗|林区|特区|市)$/.test(text);
}

function getDestinationName(region, fallbackRegion) {
  const fallback = Array.isArray(fallbackRegion) && fallbackRegion.length ? fallbackRegion : DEFAULT_REGION;
  const values = Array.isArray(region) ? region : [];
  const province = String(values[0] || fallback[0]).trim() || fallback[0];
  const city = String(values[1] || province).trim() || province;
  const district = String(values[2] || "").trim();

  if (isCountyLevelName(district)) {
    return district;
  }

  if (city === "市辖区" || city === "直辖县级行政区划") {
    return province;
  }

  return city;
}

module.exports = {
  DEFAULT_REGION,
  formatDateLabel,
  isCountyLevelName,
  getDestinationName
};

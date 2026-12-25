// Pure travel-day forecast alignment and missing-day temperature interpolation helper.
"use strict";

function enumerateTripDates(startDate, endDate, maxDays) {
  const limit = Math.max(1, Math.min(30, Number(maxDays) || 14));
  const s = Date.parse(`${String(startDate || "").trim().slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${String(endDate || "").trim().slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return [];
  const dates = [];
  for (let cur = s; cur <= e && dates.length < limit; cur += 86400000) {
    const d = new Date(cur);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${day}`);
  }
  return dates;
}

function alignForecastToTrip(startDate, endDate, forecastList) {
  const dates = enumerateTripDates(startDate, endDate, 14);
  const byDate = {};
  (Array.isArray(forecastList) ? forecastList : []).forEach((entry) => {
    if (!entry || !entry.date) return;
    byDate[String(entry.date).slice(0, 10)] = entry;
  });
  const fallback = (Array.isArray(forecastList) && forecastList[forecastList.length - 1]) || null;

  return dates.map((date, idx) => {
    const matched = byDate[date];
    if (matched) {
      return {
        dayIndex: idx + 1,
        date,
        weather: matched.weather || "多云",
        lowest: matched.lowest || "",
        highest: matched.highest || "",
        estimated: false
      };
    }
    return {
      dayIndex: idx + 1,
      date,
      weather: (fallback && fallback.weather) || "待更新",
      lowest: (fallback && fallback.lowest) || "",
      highest: (fallback && fallback.highest) || "",
      estimated: true
    };
  });
}

module.exports = {
  enumerateTripDates,
  alignForecastToTrip
};

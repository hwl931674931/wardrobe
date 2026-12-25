// Pure weather SVG icon mapping and temperature display helpers extracted from pages/home.
"use strict";

function toWeatherSvgDataUri(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const WEATHER_ICON_SVGS = {
  sunny: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g fill="none" stroke="#C77A38" stroke-linecap="round" stroke-width="5"><path d="M48 9v10M48 77v10M9 48h10M77 48h10M20.4 20.4l7.1 7.1M68.5 68.5l7.1 7.1M75.6 20.4l-7.1 7.1M27.5 68.5l-7.1 7.1"/></g><circle cx="48" cy="48" r="22" fill="#F2B35E"/><circle cx="40" cy="40" r="8" fill="#FFD89B" opacity=".8"/></svg>'
  ),
  cloud: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="47" r="20" fill="#D8D0C6"/><circle cx="56" cy="41" r="24" fill="#C8BEB4"/><circle cx="69" cy="54" r="17" fill="#D8D0C6"/><rect x="23" y="49" width="52" height="22" rx="11" fill="#D8D0C6"/><path d="M30 67h41" stroke="#FFF8F1" stroke-linecap="round" stroke-width="5" opacity=".72"/></svg>'
  ),
  rain: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#B8C1C7"/><circle cx="56" cy="34" r="21" fill="#AAB4BC"/><circle cx="68" cy="47" r="15" fill="#B8C1C7"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#B8C1C7"/><g fill="none" stroke="#6FA7BF" stroke-linecap="round" stroke-width="5"><path d="M34 70l-5 10M50 70l-5 10M66 70l-5 10"/></g></svg>'
  ),
  thunder: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#9FA8AF"/><circle cx="56" cy="34" r="21" fill="#8F9AA3"/><circle cx="68" cy="47" r="15" fill="#9FA8AF"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#9FA8AF"/><path d="M51 60L41 79h13l-5 13 18-24H54l7-8z" fill="#E0A63D"/></svg>'
  ),
  snow: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="37" r="17" fill="#D4DBDF"/><circle cx="56" cy="34" r="21" fill="#C5D0D7"/><circle cx="68" cy="47" r="15" fill="#D4DBDF"/><rect x="24" y="43" width="51" height="20" rx="10" fill="#D4DBDF"/><g fill="#8FB6C9"><circle cx="34" cy="75" r="4"/><circle cx="50" cy="80" r="4"/><circle cx="66" cy="75" r="4"/></g></svg>'
  ),
  wind: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g fill="none" stroke="#9A8B7F" stroke-linecap="round" stroke-width="6"><path d="M18 37h43c9 0 13-11 6-17-5-4-12-2-15 3"/><path d="M14 52h60"/><path d="M25 67h37c8 0 11 9 5 14-4 4-10 3-13-1"/></g></svg>'
  ),
  fog: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="38" cy="35" r="16" fill="#D8D0C6"/><circle cx="56" cy="33" r="20" fill="#C8BEB4"/><circle cx="68" cy="45" r="14" fill="#D8D0C6"/><rect x="24" y="42" width="51" height="18" rx="9" fill="#D8D0C6"/><g fill="none" stroke="#9F948C" stroke-linecap="round" stroke-width="5"><path d="M21 68h54M27 80h42"/></g></svg>'
  ),
  loading: toWeatherSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="24" fill="none" stroke="#CDBDB2" stroke-width="7" opacity=".45"/><path d="M48 24a24 24 0 0 1 24 24" fill="none" stroke="#8F6F57" stroke-linecap="round" stroke-width="7"/><circle cx="48" cy="48" r="5" fill="#8F6F57"/></svg>'
  )
};

function getWeatherIconType(condition) {
  const weather = String(condition || "").replace(/\s/g, "");

  if (!weather || weather === "天气") {
    return "cloud";
  }
  if (weather.indexOf("加载") >= 0) {
    return "loading";
  }
  if (/雷|电/.test(weather)) {
    return "thunder";
  }
  if (/雪|冰雹/.test(weather)) {
    return "snow";
  }
  if (/雨|阵雨|暴雨/.test(weather)) {
    return "rain";
  }
  if (/雾|霾|沙尘/.test(weather)) {
    return "fog";
  }
  if (/风/.test(weather)) {
    return "wind";
  }
  if (/多云|阴|云/.test(weather)) {
    return "cloud";
  }
  if (/晴/.test(weather)) {
    return "sunny";
  }

  return "cloud";
}

function getWeatherIconSvg(condition) {
  return WEATHER_ICON_SVGS[getWeatherIconType(condition)] || WEATHER_ICON_SVGS.cloud;
}

function formatWeatherTemperature(weatherData, fallbackText) {
  const data = weatherData && typeof weatherData === "object" ? weatherData : {};
  const lowest = String(data.lowest || "").trim();
  const highest = String(data.highest || "").trim();
  const temperature = String(data.temperature || "").trim();

  if (lowest && lowest !== "--" && highest && highest !== "--") {
    return `${lowest} ~ ${highest}`;
  }
  if (highest && highest !== "--") {
    return highest;
  }
  if (lowest && lowest !== "--") {
    return lowest;
  }

  return temperature || fallbackText || "-- ~ --";
}

module.exports = {
  WEATHER_ICON_SVGS,
  toWeatherSvgDataUri,
  getWeatherIconType,
  getWeatherIconSvg,
  formatWeatherTemperature
};

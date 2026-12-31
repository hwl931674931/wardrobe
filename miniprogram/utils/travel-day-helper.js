// Pure travel itinerary date generator & packing progress metrics (zero wx dependency).
"use strict";

const MAX_TRIP_DAYS = 14;

function buildTripDateRange(startDateStr, dayCount) {
  const days = Math.max(1, Math.min(MAX_TRIP_DAYS, Math.floor(Number(dayCount) || 1)));
  const match = String(startDateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return [];

  // Reject calendar overflow instead of silently moving the trip to another month.
  const start = new Date(`${match[0]}T00:00:00Z`);
  const startMs = start.getTime();
  if (!Number.isFinite(startMs) || start.toISOString().slice(0, 10) !== match[0]) return [];
  const result = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(startMs + i * 24 * 60 * 60 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    result.push({
      dayIndex: i + 1,
      dayId: String(i + 1),
      label: `Day ${i + 1}`,
      date: `${yyyy}-${mm}-${dd}`,
      shortDate: `${mm}/${dd}`
    });
  }
  return result;
}

function summarizePackingProgress(packingItems, checkedMap) {
  const items = (Array.isArray(packingItems) ? packingItems : []).filter(Boolean);
  const checked = checkedMap && typeof checkedMap === "object" ? checkedMap : {};
  const total = items.length;
  let done = 0;
  const remainingLabels = [];

  items.forEach((item) => {
    const key = typeof item === "string" ? item : String(item.id || item.key || item.label || "").trim();
    const label = typeof item === "string" ? item : String(item.label || item.name || key).trim();
    if (key && checked[key]) {
      done += 1;
    } else if (label) {
      remainingLabels.push(label);
    }
  });

  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return {
    total,
    done,
    remaining: Math.max(0, total - done),
    percent,
    isComplete: total > 0 && done === total,
    remainingLabels: remainingLabels.slice(0, 5)
  };
}

function collectUniqueTripOutfitIds(days) {
  const seen = new Set();
  (Array.isArray(days) ? days : []).forEach((day) => {
    if (!day || !Array.isArray(day.outfitItemIds)) return;
    day.outfitItemIds.forEach((id) => {
      const clean = String(id || "").trim();
      if (clean) seen.add(clean);
    });
  });
  return Array.from(seen);
}

module.exports = {
  MAX_TRIP_DAYS,
  buildTripDateRange,
  summarizePackingProgress,
  collectUniqueTripOutfitIds
};

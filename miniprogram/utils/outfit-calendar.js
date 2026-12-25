// Pure outfit wear-calendar builder & streak analytics (zero wx dependency).
"use strict";

function toDateKey(input) {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}/.test(input.trim())) {
    return input.trim().slice(0, 10);
  }
  const ts = Number(input);
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildMonthCalendar(year, month, records) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new Error("INVALID_CALENDAR_MONTH");
  }
  const byDate = {};
  (Array.isArray(records) ? records : []).forEach((rec) => {
    if (!rec) return;
    const key = toDateKey(rec.date || rec.wornAt || rec.createdAt);
    if (!key) return;
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(rec);
  });

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prefix = `${y}-${String(m).padStart(2, "0")}`;
  const days = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const key = `${prefix}-${String(d).padStart(2, "0")}`;
    const list = byDate[key] || [];
    days.push({
      date: key,
      day: d,
      weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(),
      count: list.length,
      hasOutfit: list.length > 0
    });
  }
  return { year: y, month: m, daysInMonth, days };
}

function calculateWearStreak(records, todayDateKey) {
  const dates = new Set();
  (Array.isArray(records) ? records : []).forEach((rec) => {
    const key = toDateKey(rec && (rec.date || rec.wornAt || rec.createdAt));
    if (key) dates.add(key);
  });
  const anchor = toDateKey(todayDateKey);
  if (!anchor || !dates.has(anchor)) return 0;

  let streak = 0;
  let cursor = Date.parse(`${anchor}T00:00:00Z`);
  while (dates.has(toDateKey(cursor))) {
    streak += 1;
    cursor -= 24 * 60 * 60 * 1000;
  }
  return streak;
}

function summarizeMonthlyOutfits(year, month, records) {
  const cal = buildMonthCalendar(year, month, records);
  const loggedDays = cal.days.filter((d) => d.hasOutfit).length;
  const totalOutfits = cal.days.reduce((sum, d) => sum + d.count, 0);
  const coverageRate = cal.daysInMonth > 0 ? Number((loggedDays / cal.daysInMonth).toFixed(3)) : 0;
  return {
    year: cal.year,
    month: cal.month,
    daysInMonth: cal.daysInMonth,
    loggedDays,
    totalOutfits,
    coverageRate
  };
}

module.exports = {
  toDateKey,
  buildMonthCalendar,
  calculateWearStreak,
  summarizeMonthlyOutfits
};

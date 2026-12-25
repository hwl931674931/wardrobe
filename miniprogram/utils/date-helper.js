// Pure local date formatting and arithmetic helpers shared by home and travel pages.
"use strict";

function padNumber(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function formatDate(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;
}

function getTodayString(nowOverride) {
  const now = nowOverride instanceof Date ? nowOverride : new Date();
  return formatDate(now);
}

function toDate(dateString) {
  return new Date(`${dateString}T00:00:00`);
}

function addDays(dateString, days) {
  const nextDate = toDate(dateString);
  nextDate.setDate(nextDate.getDate() + days);
  return formatDate(nextDate);
}

module.exports = {
  padNumber,
  formatDate,
  getTodayString,
  toDate,
  addDays
};

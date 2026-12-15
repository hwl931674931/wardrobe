const { envList } = require("../envList");

function normalizeEnvId(value) {
  return String(value || "").trim();
}

// Fall back to the DevTools environment list or DYNAMIC_CURRENT_ENV when env.js is not generated.
const envId =
  normalizeEnvId("") ||
  (Array.isArray(envList) ? envList.map(normalizeEnvId).find(Boolean) || "" : "");

module.exports = {
  envId
};

const SESSION_STORAGE_KEY = "closet_codex_session_v1";

function saveSession(session) {
  try {
    wx.setStorageSync(SESSION_STORAGE_KEY, session);
  } catch (error) {
    console.warn("save session failed", error);
  }
}

function clearSession() {
  try {
    wx.removeStorageSync(SESSION_STORAGE_KEY);
  } catch (error) {
    console.warn("clear session failed", error);
  }
}

module.exports = {
  SESSION_STORAGE_KEY,
  saveSession,
  clearSession
};

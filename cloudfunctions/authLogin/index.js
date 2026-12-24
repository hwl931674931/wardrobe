const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

exports.main = async () => {
  const wxContext = cloud.getWXContext();

  if (!wxContext.OPENID) {
    throw new Error("AUTH_LOGIN_NO_OPENID");
  }

  return {
    openId: wxContext.OPENID,
    unionId: wxContext.UNIONID || "",
    appId: wxContext.APPID || ""
  };
};

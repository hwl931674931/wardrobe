const PAGE_SHARE_CONFIG = {
  home: {
    title: "今日穿搭｜适配每日天气与心情，穿搭自有格调",
    path: "/pages/home/index"
  },
  wardrobe: {
    title: "我的衣橱｜数字化精致衣橱，让每一件衣物都发光",
    path: "/pages/wardrobe/index"
  },
  travel: {
    title: "旅行计划｜一站式旅途穿搭，从容出发自在美丽",
    path: "/pages/travel/index"
  },
  inspiration: {
    title: "穿搭分享｜发现好看的搭配，跟着穿出你的风格",
    path: "/pages/inspiration/index"
  }
};

const DEFAULT_PAGE_KEY = "home";

function showNativeShareMenu() {
  if (!wx.showShareMenu) {
    return;
  }

  wx.showShareMenu({
    withShareTicket: true,
    menus: ["shareAppMessage", "shareTimeline"]
  });
}

function getShareConfig(pageKey) {
  return PAGE_SHARE_CONFIG[pageKey] || PAGE_SHARE_CONFIG[DEFAULT_PAGE_KEY];
}

function getShareAppMessage(pageKey) {
  const config = getShareConfig(pageKey);

  return {
    title: config.title,
    path: config.path
  };
}

function getShareTimeline(pageKey) {
  const config = getShareConfig(pageKey);

  return {
    title: config.title,
    query: ""
  };
}

module.exports = {
  showNativeShareMenu,
  getShareAppMessage,
  getShareTimeline
};

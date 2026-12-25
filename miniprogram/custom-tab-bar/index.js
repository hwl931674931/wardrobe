const { getActiveThemeId, getActiveThemeStyle } = require("../utils/theme");

Component({
  data: {
    selected: "/pages/home/index",
    hidden: false,
    switchingPath: "",
    themeId: getActiveThemeId(),
    themeStyle: getActiveThemeStyle(),
    tabs: [
      {
        text: "今日穿搭",
        path: "/pages/home/index",
        short: "穿搭",
        icon: "/images/tab/outfit.svg",
        iconClass: "tab-icon-outfit"
      },
      {
        text: "我的衣橱",
        path: "/pages/wardrobe/index",
        short: "衣橱",
        icon: "/images/tab/wardrobe.svg",
        iconClass: "tab-icon-wardrobe"
      },
      {
        text: "旅行规划",
        path: "/pages/travel/index",
        short: "旅行",
        icon: "/images/tab/travel.svg",
        iconClass: "tab-icon-travel"
      },
      {
        text: "穿搭灵感",
        path: "/pages/inspiration/index",
        short: "灵感",
        icon: "/images/tab/inspiration.svg",
        iconClass: "tab-icon-inspiration"
      },
      {
        text: "个人中心",
        path: "/pages/profile/index",
        short: "我的",
        icon: "/images/tab/profile.svg",
        iconClass: "tab-icon-profile"
      }
    ]
  },

  methods: {
    onSwitch(event) {
      const path = event.currentTarget.dataset.path;
      if (!path || path === this.data.selected || this.data.switchingPath) {
        return;
      }

      const previousSelected = this.data.selected;
      this.setData({
        selected: path,
        switchingPath: path
      });

      wx.switchTab({
        url: path,
        fail: () => {
          this.setData({
            selected: previousSelected
          });
        },
        complete: () => {
          if (this.data.switchingPath === path) {
            this.setData({
              switchingPath: ""
            });
          }
        }
      });
    }
  }
});

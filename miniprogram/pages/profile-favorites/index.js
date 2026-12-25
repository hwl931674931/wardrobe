const app = getApp();
const { resolveDisplaySubCategory } = require("../../utils/item-display");

const CATEGORY_LABEL_MAP = {
  tops: "上装",
  bottoms: "下装",
  dresses: "裙装",
  outers: "外套",
  shoes: "鞋包"
};

function normalizeTextArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }

  return String(value || "")
    .split(/[\s,，、/]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getItemImage(item) {
  return String(
    (item && (item.displayImage || item.cutoutImage || item.processedImage || item.image || item.sourceImage)) || ""
  ).trim();
}

function buildFavoriteItems(state) {
  const favoriteIds = Array.isArray(state && state.favorites) ? state.favorites : [];
  const wardrobeMap = (Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : []).reduce(
    (result, item) => {
      const id = String((item && item.id) || "").trim();
      if (id) {
        result[id] = item;
      }
      return result;
    },
    {}
  );

  return favoriteIds
    .map((id) => wardrobeMap[String(id || "").trim()])
    .filter(Boolean)
    .map((item) => {
      const seasonList = normalizeTextArray(item.season);
      const occasionList = normalizeTextArray(item.occasions);
      const colorList = normalizeTextArray(item.colors);
      const brand = String(item.brand || "").trim();
      const wearCount = Number.parseInt(item.wearCount, 10) || 0;
      const purchasePrice = String(item.purchasePrice || "").trim();

      return {
        id: String(item.id || "").trim(),
        image: getItemImage(item),
        title: String(item.title || "").trim() || "未命名单品",
        // ⚠️ 原写法直接取 item.kind（英文枚举 Top/Bottom/…/Transfer）渲染到界面，
        // 收藏列表与详情弹层都会露英文。改为展示专用字段。
        kind: String(item.kind || "").trim() || "衣橱单品",
        displaySubCategory: resolveDisplaySubCategory(item),
        brand: brand || "未填写品牌",
        categoryLabel: CATEGORY_LABEL_MAP[String(item.category || "").trim()] || "衣橱单品",
        seasonText: seasonList.join(" · "),
        occasionText: occasionList.join(" · "),
        colorText: colorList.join(" · "),
        priceText: purchasePrice ? `¥${purchasePrice}` : "未填写",
        wearCountText: `${wearCount} 次`,
        styleText: normalizeTextArray(item.styles).join(" · ")
      };
    });
}

Page({
  data: {
    items: [],
    count: 0,
    showDetailSheet: false,
    detailItem: null
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    this.syncPage();

    app
      .ensureReady()
      .then(() => this.syncPage())
      .catch((error) => {
        console.warn("[profile-favorites] background sync failed", error);
      });
  },

  syncPage() {
    const items = buildFavoriteItems(app.getState());
    const currentDetailId = this.data.detailItem && this.data.detailItem.id;
    const nextDetailItem = currentDetailId ? items.find((item) => item.id === currentDetailId) || null : null;

    this.setData({
      items,
      count: items.length,
      detailItem: nextDetailItem,
      showDetailSheet: !!nextDetailItem && this.data.showDetailSheet
    });
  },

  onItemTap(event) {
    const id = String(event.currentTarget.dataset.id || "").trim();
    const detailItem = (this.data.items || []).find((item) => item.id === id) || null;

    if (!detailItem) {
      return;
    }

    this.setData({
      showDetailSheet: true,
      detailItem
    });
  },

  onDetailMaskTap() {
    this.setData({
      showDetailSheet: false,
      detailItem: null
    });
  },

  onDetailPanelTap() {},

  onPreviewImageTap() {
    const image = String((this.data.detailItem && this.data.detailItem.image) || "").trim();
    if (!image) {
      return;
    }

    wx.previewImage({
      current: image,
      urls: [image]
    });
  },

  async onToggleFavorite(event) {
    const itemId = String(event.currentTarget.dataset.id || "").trim();
    if (!itemId) {
      return;
    }

    const state = app.getState();
    const favorites = (Array.isArray(state.favorites) ? state.favorites : []).filter((id) => id !== itemId);
    await app.updateState({ favorites });
    this.syncPage();

    if (this.data.detailItem && this.data.detailItem.id === itemId) {
      this.setData({
        showDetailSheet: false,
        detailItem: null
      });
    }

    wx.showToast({
      title: "已从收藏中移出",
      icon: "none"
    });
  }
});

const app = getApp();
const cloud = require("../../utils/cloud");
const {
  defaultState,
  defaultCloudImages,
  wardrobeItems: seedWardrobeItems
} = require("../../utils/data");
const { showNativeShareMenu, getShareAppMessage, getShareTimeline } = require("../../utils/share");
const { resolveDisplaySubCategory } = require("../../utils/item-display");

const DEMO_WARDROBE_ITEM_IDS = seedWardrobeItems.reduce((result, item) => {
  result[item.id] = true;
  return result;
}, {});

const PUBLISH_SCENES = [
  { id: "通勤", label: "通勤" },
  { id: "轻松", label: "轻松" },
  { id: "精致", label: "精致" },
  { id: "运动", label: "运动" }
];

const MOCK_TRANSFER_POSTS = [
  {
    id: "mock-transfer-french-cardigan",
    title: "法式温柔通勤搭配",
    image: defaultCloudImages.creamKnitCardigan,
    author: "Mia 的衣橱",
    caption: "米白针织开衫搭配直筒牛仔裤，温柔又利落的通勤穿搭。",
    sceneLabel: "通勤",
    outfitItemIds: ["mock-cardigan", "mock-jeans"],
    category: "tops",
    tags: ["tops", "outfit"],
    viewCount: 128,
    likeCount: 12,
    followCount: 6,
    status: "published",
    accent: "outfit",
    createdAt: "2026-04-18T10:00:00.000Z"
  },
  {
    id: "mock-transfer-office-shirt",
    title: "办公室廓形衬衫搭配",
    image: defaultCloudImages.freshOfficeLook,
    author: "Luna 的衣橱",
    caption: "廓形白衬衫叠穿西装外套，轻商务叠穿层次感。",
    sceneLabel: "通勤",
    outfitItemIds: ["mock-shirt"],
    category: "tops",
    tags: ["tops", "outfit"],
    viewCount: 96,
    likeCount: 8,
    followCount: 3,
    status: "published",
    accent: "outfit",
    createdAt: "2026-04-17T16:00:00.000Z"
  },
  {
    id: "mock-transfer-black-dress",
    title: "小黑裙约会穿搭",
    image: defaultCloudImages.blackVelvetDress,
    author: "Nora 的衣橱",
    caption: "经典小黑裙配细带高跟鞋，约会晚餐点睛之选。",
    sceneLabel: "精致",
    outfitItemIds: ["mock-dress"],
    category: "dresses",
    tags: ["dresses", "outfit"],
    viewCount: 211,
    likeCount: 19,
    followCount: 9,
    status: "published",
    accent: "outfit",
    createdAt: "2026-04-16T12:00:00.000Z"
  }
];

const TRANSFER_VIEW_TABS = [
  { id: "following", label: "关注" },
  { id: "discover", label: "发现" },
  { id: "trending", label: "热门" }
];
const TRANSFER_CATEGORY_FILTERS = [
  { id: "all", label: "全部" },
  { id: "tops", label: "上衣" },
  { id: "bottoms", label: "下装" },
  { id: "dresses", label: "连衣裙" },
  { id: "outers", label: "外套" },
  { id: "shoes", label: "鞋包" }
];

function normalizeTextArray(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).map((item) => String(item).trim()).filter(Boolean);
  }

  return String(value || "")
    .split(/[\s,，、]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildFavoriteMap(favorites) {
  const favoriteMap = {};
  (favorites || []).forEach((id) => {
    favoriteMap[id] = true;
  });
  return favoriteMap;
}

function mergeFavoriteIds(left, right) {
  const result = [];
  const seen = {};
  []
    .concat(Array.isArray(left) ? left : [])
    .concat(Array.isArray(right) ? right : [])
    .map((id) => String(id || "").trim())
    .filter(Boolean)
    .forEach((id) => {
      if (!seen[id]) {
        seen[id] = true;
        result.push(id);
      }
    });
  return result;
}

function normalizeTransferPost(post = {}) {
  const id = String(post.id || post._id || "").trim();
  return {
    id,
    title: String(post.title || "穿搭分享").trim(),
    image: String(post.image || defaultCloudImages.freshOfficeLook).trim(),
    author: String(post.author || post.ownerNickname || "衣橱用户").trim(),
    ownerAvatar: String(post.ownerAvatar || "").trim(),
    isOwner: !!post.isOwner,
    caption: String(post.caption || post.transferNote || "这套穿搭欢迎「跟着穿」到你的衣橱。").trim(),
    sceneLabel: String(post.sceneLabel || "").trim(),
    outfitItemIds: Array.isArray(post.outfitItemIds) ? post.outfitItemIds : [],
    outfitItems: Array.isArray(post.outfitItems) ? post.outfitItems : [],
    category: String(post.category || "tops").trim(),
    tags: Array.isArray(post.tags) ? post.tags : ["outfit", post.category].filter(Boolean),
    viewCount: Number(post.viewCount || 0),
    likeCount: Number(post.likeCount !== undefined ? post.likeCount : post.favoriteCount || 0),
    followCount: Number(post.followCount !== undefined ? post.followCount : post.syncCount || 0),
    status: String(post.status || "published").trim(),
    accent: post.accent || "outfit",
    createdAt: String(post.createdAt || post.publishedAt || post.updatedAt || "").trim(),
    updatedAt: String(post.updatedAt || "").trim()
  };
}

function buildFeedColumns(cards) {
  const leftColumn = [];
  const rightColumn = [];

  (cards || []).forEach((item, index) => {
    if (index % 2 === 0) {
      leftColumn.push(item);
    } else {
      rightColumn.push(item);
    }
  });

  return {
    leftColumn,
    rightColumn
  };
}

function getTransferFavoriteIds(state) {
  return Array.isArray(state && state.transferFavoritePostIds) ? state.transferFavoritePostIds : [];
}

function getTransferViewCountMap(state) {
  return state && state.transferMockViewCounts && typeof state.transferMockViewCounts === "object"
    ? state.transferMockViewCounts
    : {};
}

function getWardrobeImage(item) {
  return String((item && (item.cutoutImage || item.processedImage || item.image || item.sourceImage)) || "").trim();
}

function buildWardrobeTransferPosts(state) {
  const userProfile = (state && state.userProfile) || defaultState.userProfile;
  const author = userProfile.nickname || "我的衣橱";

  return getUserWardrobeItems(state)
    .filter((item) => item && item.isForTransfer)
    .map((item) => {
      const postId = String(item.transferPostId || `local-transfer-${item.id}`);
      const styles = normalizeTextArray(item.styles);
      return {
        id: postId,
        title: item.title || "我的穿搭分享",
        image: getWardrobeImage(item) || defaultCloudImages.freshOfficeLook,
        author,
        caption: item.transferNote || "这套搭配分享给你，欢迎「跟着穿」。",
        outfitItemIds: [String(item.id || "")].filter(Boolean),
        category: item.category || "tops",
        tags: ["outfit"].concat(styles).concat(item.category ? [item.category] : []),
        viewCount: Number(item.transferViewCount || 0),
        likeCount: Number(item.transferFavoriteCount || 0),
        followCount: 0,
        status: item.transferStatus || "published",
        accent: "outfit",
        createdAt: item.transferPublishedAt || item.createdAt || ""
      };
    });
}

function buildTransferPosts(state, options = {}) {
  const viewCountMap = getTransferViewCountMap(state);
  const seedPosts = options.includeMockPosts === false ? [] : MOCK_TRANSFER_POSTS;
  return seedPosts
    .concat(buildWardrobeTransferPosts(state))
    .filter((item) => item && item.status === "published")
    .map((item) =>
      Object.assign({}, item, {
        viewCount: Number(viewCountMap[item.id] || item.viewCount || 0),
        likeCount: Number(item.likeCount || 0)
      })
    );
}

function normalizeCloudTransferPosts(posts) {
  return (Array.isArray(posts) ? posts : [])
    .filter((item) => item && String(item.id || item._id || "").trim())
    .map(normalizeTransferPost);
}

function normalizeTransferCategory(value) {
  const category = String(value || "all").trim();
  return TRANSFER_CATEGORY_FILTERS.some((item) => item.id === category) ? category : "all";
}

function normalizeTransferTab(value) {
  const tab = String(value || "discover").trim();
  return TRANSFER_VIEW_TABS.some((item) => item.id === tab) ? tab : "discover";
}

function filterTransferPosts(posts, tab, category, favoriteMap) {
  let nextPosts = (Array.isArray(posts) ? posts : []).slice();
  const currentCategory = normalizeTransferCategory(category);
  const currentTab = normalizeTransferTab(tab);

  if (currentTab === "following") {
    nextPosts = nextPosts.filter((item) => favoriteMap[item.id]);
  }

  if (currentCategory !== "all") {
    nextPosts = nextPosts.filter((item) => {
      if (item.category === currentCategory) {
        return true;
      }
      return (item.tags || []).indexOf(currentCategory) >= 0;
    });
  }

  if (currentTab === "trending") {
    return nextPosts.sort((left, right) => {
      const viewDiff = Number(right.viewCount || 0) - Number(left.viewCount || 0);
      if (viewDiff) {
        return viewDiff;
      }
      return String(right.createdAt || "").localeCompare(String(left.createdAt || ""));
    });
  }

  return nextPosts.sort((left, right) => String(right.createdAt || "").localeCompare(String(left.createdAt || "")));
}

function getUserWardrobeItems(state) {
  const source = Array.isArray(state && state.wardrobeItems) ? state.wardrobeItems : [];
  return source.filter((item) => !DEMO_WARDROBE_ITEM_IDS[item.id]);
}

function normalizeSyncedWardrobeItem(item = {}) {
  const nextItem = Object.assign({}, item);
  nextItem.id = String(nextItem.id || nextItem._id || "").trim();
  delete nextItem._id;
  delete nextItem._openid;
  delete nextItem.userOpenId;
  return nextItem.id ? nextItem : null;
}

Page({
  data: {
    tabs: TRANSFER_VIEW_TABS,
    filters: TRANSFER_CATEGORY_FILTERS,
    currentTab: "discover",
    currentFilter: "all",
    leftColumn: [],
    rightColumn: [],
    favoriteMap: {},
    isLoggedIn: false,
    selectedTransferPost: null,
    showTransferDetail: false,
    transferLoading: false,
    transferSource: "local",
    showPublishPanel: false,
    publishItems: [],
    publishScenes: PUBLISH_SCENES,
    publishSelectedIds: [],
    publishSelectedMap: {},
    publishTitle: "",
    publishCaption: "",
    publishScene: "通勤",
    publishSubmitting: false
  },

  onLoad() {
    showNativeShareMenu();
  },

  onShareAppMessage() {
    return getShareAppMessage("inspiration");
  },

  onShareTimeline() {
    return getShareTimeline("inspiration");
  },

  onShow() {
    require("../../utils/theme").applyThemeToPage(this);
    this.syncPage();
    this.syncTabBar();
    this.loadTransferPosts({ silent: true });

    app
      .ensureReady()
      .then(() => {
        this.syncPage();
        return this.loadTransferPosts({ silent: true });
      })
      .catch((error) => {
        console.warn("[inspiration] background refresh failed", error);
      });
  },

  syncTabBar() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: "/pages/inspiration/index" });
    }
  },

  syncPage() {
    const state = app.getState();
    const filterId = normalizeTransferCategory(state.ootdFilter || "all");
    const currentTab = normalizeTransferTab(state.ootdTab || "discover");
    const authState = state.auth || defaultState.auth;
    const localTab = authState.isLoggedIn ? currentTab : currentTab === "trending" ? "trending" : "discover";
    const favoriteIds = mergeFavoriteIds(getTransferFavoriteIds(state), this._remoteFavoritePostIds || []);
    const favoriteMap = buildFavoriteMap(favoriteIds);
    const transferPosts =
      this._remoteTransferLoaded === true
        ? normalizeCloudTransferPosts(this._remoteTransferPosts)
        : filterTransferPosts(
            buildTransferPosts(state, {
              includeMockPosts: !authState.isLoggedIn
            }),
            localTab,
            filterId,
            favoriteMap
          );
    const columns = buildFeedColumns(transferPosts);

    this.setData({
      currentTab,
      currentFilter: filterId,
      leftColumn: columns.leftColumn,
      rightColumn: columns.rightColumn,
      favoriteMap,
      isLoggedIn: !!authState.isLoggedIn
    });
  },

  async loadTransferPosts(options = {}) {
    const state = app.getState();
    const authState = state.auth || defaultState.auth;
    const filterId = normalizeTransferCategory(state.ootdFilter || "all");
    const currentTab = normalizeTransferTab(state.ootdTab || "discover");
    const requestKey = `${currentTab}:${filterId}:${Date.now()}`;
    this._transferRequestKey = requestKey;

    if (!authState.isLoggedIn || !app.globalData.cloudReady) {
      this._remoteTransferLoaded = false;
      this._remoteTransferPosts = [];
      this._remoteFavoritePostIds = [];
      this.setData({
        transferLoading: false,
        transferSource: "local"
      });
      this.syncPage();
      return;
    }

    if (!options.silent) {
      this.setData({
        transferLoading: true
      });
    }

    try {
      const payload = await cloud.fetchTransferPosts({
        tab: currentTab,
        category: filterId,
        limit: 40
      });

      if (this._transferRequestKey !== requestKey) {
        return;
      }

      this._remoteTransferLoaded = true;
      this._remoteTransferPosts = normalizeCloudTransferPosts(payload.posts);
      this._remoteFavoritePostIds = Array.isArray(payload.favoritePostIds) ? payload.favoritePostIds : [];
      this.setData({
        transferLoading: false,
        transferSource: "cloud"
      });
      this.syncPage();
    } catch (error) {
      console.warn("[inspiration] load transfer posts fallback to local", error);
      if (this._transferRequestKey !== requestKey) {
        return;
      }
      this._remoteTransferLoaded = false;
      this._remoteTransferPosts = [];
      this._remoteFavoritePostIds = [];
      this.setData({
        transferLoading: false,
        transferSource: "local"
      });
      this.syncPage();
    }
  },

  async onTabTap(event) {
    const tab = event.currentTarget.dataset.tab;
    await app.updateState(
      {
        ootdTab: tab
      },
      { sync: false }
    );
    this._remoteTransferLoaded = false;
    this.syncPage();
    this.loadTransferPosts();
  },

  async onFilterTap(event) {
    const filter = event.currentTarget.dataset.filter;
    await app.updateState(
      {
        ootdFilter: filter
      },
      { sync: false }
    );
    this._remoteTransferLoaded = false;
    this.syncPage();
    this.loadTransferPosts();
  },

  async onToggleFavorite(event) {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const id = event.currentTarget.dataset.id;
    const state = app.getState();
    const transferFavorites = getTransferFavoriteIds(state).slice();
    const transferIndex = transferFavorites.indexOf(id);

    if (this._remoteTransferLoaded === true && app.globalData.cloudReady) {
      try {
        const payload = await cloud.toggleTransferFavorite(id);
        const nextFavorites = transferFavorites.filter((postId) => postId !== id);
        if (payload.liked) {
          nextFavorites.push(id);
        }
        await app.updateState(
          {
            transferFavoritePostIds: nextFavorites
          },
          { sync: false }
        );
        this._remoteFavoritePostIds = payload.liked
          ? mergeFavoriteIds(this._remoteFavoritePostIds || [], [id])
          : (this._remoteFavoritePostIds || []).filter((postId) => postId !== id);
        this.patchTransferPost(id, {
          likeCount: Number(payload.likeCount || 0)
        });
        this.syncPage();
        this.loadTransferPosts({ silent: true });
        wx.showToast({
          title: payload.liked ? "已喜欢这套穿搭" : "已取消喜欢",
          icon: "none"
        });
        return;
      } catch (error) {
        console.warn("[inspiration] toggle cloud favorite failed, use local fallback", error);
      }
    }

    let transferMessage = "已喜欢这套穿搭";

    if (transferIndex >= 0) {
      transferFavorites.splice(transferIndex, 1);
      transferMessage = "已取消喜欢";
    } else {
      transferFavorites.push(id);
    }

    await app.updateState(
      {
        transferFavoritePostIds: transferFavorites
      },
      { sync: false }
    );
    this.syncPage();
    wx.showToast({
      title: transferMessage,
      icon: "none"
    });
  },

  patchTransferPost(postId, patch = {}) {
    const id = String(postId || "").trim();
    if (!id) {
      return;
    }

    const applyPatch = (item) => item && item.id === id ? Object.assign({}, item, patch) : item;
    if (Array.isArray(this._remoteTransferPosts)) {
      this._remoteTransferPosts = this._remoteTransferPosts.map(applyPatch);
    }

    if (this.data.selectedTransferPost && this.data.selectedTransferPost.id === id) {
      this.setData({
        selectedTransferPost: Object.assign({}, this.data.selectedTransferPost, patch)
      });
    }
  },

  findTransferPost(id) {
    const postId = String(id || "").trim();
    if (!postId) {
      return null;
    }

    const cards = []
      .concat(this.data.leftColumn || [])
      .concat(this.data.rightColumn || []);
    return cards.find((item) => item.id === postId) || null;
  },

  async onPostCardTap(event) {
    const post = this.findTransferPost(event.currentTarget.dataset.id);
    if (!post) {
      return;
    }

    if (this._remoteTransferLoaded === true && app.globalData.cloudReady) {
      try {
        const detailPayload = await cloud.fetchTransferPostDetail(post.id);
        const viewPayload = await cloud.incrementTransferPostView(post.id);
        const nextPost = normalizeTransferPost(
          Object.assign({}, post, detailPayload.post || {}, {
            viewCount: Number(viewPayload.viewCount || (detailPayload.post && detailPayload.post.viewCount) || post.viewCount || 0)
          })
        );

        this.patchTransferPost(post.id, nextPost);
        this.setData({
          selectedTransferPost: nextPost,
          showTransferDetail: true
        });
        this.syncPage();
        return;
      } catch (error) {
        console.warn("[inspiration] open cloud transfer detail failed, use local fallback", error);
      }
    }

    const state = app.getState();
    const viewMap = Object.assign({}, getTransferViewCountMap(state), {
      [post.id]: Number(post.viewCount || 0) + 1
    });
    const nextPost = Object.assign({}, post, {
      viewCount: viewMap[post.id]
    });

    await app.updateState(
      {
        transferMockViewCounts: viewMap
      },
      { sync: false }
    );

    this.setData({
      selectedTransferPost: nextPost,
      showTransferDetail: true
    });
    this.syncPage();
  },

  onCloseTransferDetail() {
    this.setData({
      selectedTransferPost: null,
      showTransferDetail: false
    });
  },

  onTransferPanelTap() {},

  async onSyncSelectedTransferToWardrobe() {
    const post = this.data.selectedTransferPost;
    if (!post) {
      return;
    }

    if (!(await app.requireLoginAction())) {
      return;
    }

    const state = app.getState();
    const followedOutfits = Array.isArray(state.followedOutfits) ? state.followedOutfits.slice() : [];
    const alreadyFollowed = followedOutfits.some(
      (item) => item && (item.postId === post.id || item.id === `follow-${post.id}`)
    );

    if (alreadyFollowed) {
      wx.showToast({
        title: "已经收藏过这套穿搭灵感",
        icon: "none"
      });
      return;
    }

    const fallbackSnapshot = {
      id: `follow-${post.id}`,
      postId: post.id,
      title: post.title || "穿搭分享",
      image: post.image || "",
      author: post.author || "",
      caption: post.caption || "",
      sceneLabel: post.sceneLabel || "",
      category: post.category || "tops",
      colors: Array.isArray(post.colors) ? post.colors : [],
      styles: Array.isArray(post.styles) ? post.styles : [],
      outfitItemIds: (post.outfitItemIds || []).slice(),
      outfitItems: Array.isArray(post.outfitItems) ? post.outfitItems.slice() : [],
      followedAt: new Date().toISOString()
    };

    if (this._remoteTransferLoaded === true && app.globalData.cloudReady) {
      try {
        const payload = await cloud.followOutfitToWardrobe(post.id);
        const followedOutfit = (payload && payload.followedOutfit) || fallbackSnapshot;

        await app.updateState((latestState) => {
          const list = Array.isArray(latestState.followedOutfits) ? latestState.followedOutfits : [];
          const exists = list.some((item) => item && item.postId === post.id);
          return exists ? {} : { followedOutfits: [followedOutfit].concat(list).slice(0, 60) };
        }, { sync: false });

        this.patchTransferPost(post.id, {
          followCount: Number(post.followCount || 0) + (payload.alreadyFollowed ? 0 : 1)
        });

        wx.showToast({
          title: payload.alreadyFollowed ? "已经收藏过这套穿搭灵感" : "已加入「跟着穿」灵感收藏",
          icon: "none"
        });
        return;
      } catch (error) {
        console.warn("[inspiration] cloud follow outfit failed, use local fallback", error);
      }
    }

    await app.updateState({
      followedOutfits: [fallbackSnapshot].concat(followedOutfits).slice(0, 60)
    }, { sync: false });

    wx.showToast({
      title: "已加入「跟着穿」灵感收藏",
      icon: "none"
    });
  },

  async onDeleteSelectedPost() {
    const post = this.data.selectedTransferPost;
    if (!post || !post.id || !post.isOwner) {
      return;
    }

    const confirmed = await new Promise((resolve) => {
      wx.showModal({
        title: "删除穿搭分享",
        content: "删除后将从社区移除，无法恢复，是否继续？",
        confirmText: "删除",
        confirmColor: "#b44b4b",
        success: (res) => resolve(!!res.confirm),
        fail: () => resolve(false)
      });
    });
    if (!confirmed) {
      return;
    }

    try {
      await cloud.deleteTransferPost(post.id);
      this._remoteTransferPosts = (this._remoteTransferPosts || []).filter((item) => item && item.id !== post.id);
      this.setData({
        selectedTransferPost: null,
        showTransferDetail: false
      });
      this.syncPage();
      wx.showToast({
        title: "已删除分享",
        icon: "none"
      });
    } catch (error) {
      console.warn("[inspiration] delete post failed", error);
      wx.showToast({
        title: "删除失败，请稍后重试",
        icon: "none"
      });
    }
  },

  async onReportSelectedPost() {
    const post = this.data.selectedTransferPost;
    if (!post || !post.id) {
      return;
    }
    if (!(await app.requireLoginAction())) {
      return;
    }

    const reasons = ["广告或垃圾信息", "低俗或不适宜内容", "图片与穿搭无关", "其他违规内容"];
    wx.showActionSheet({
      itemList: reasons,
      success: async (res) => {
        const reason = reasons[res.tapIndex];
        if (!reason) return;
        try {
          if (this._remoteTransferLoaded === true && app.globalData.cloudReady) {
            await cloud.reportTransferPost(post.id, reason);
          }
          wx.showToast({
            title: "已收到举报，我们会尽快核实",
            icon: "none"
          });
        } catch (error) {
          console.warn("[inspiration] report post failed", error);
          wx.showToast({
            title: "提交失败，请稍后重试",
            icon: "none"
          });
        }
      }
    });
  },

  async onFabTap() {
    if (!(await app.requireLoginAction())) {
      return;
    }

    const state = app.getState();
    const wardrobeItems = getUserWardrobeItems(state).filter(
      (item) => item && String(item.kind || "").trim() !== "Outfit"
    );
    if (!wardrobeItems.length) {
      wx.showToast({
        title: "请先在衣橱录入单品",
        icon: "none"
      });
      return;
    }

    const publishItems = wardrobeItems
      .slice(0, 30)
      .map((item) => ({
        id: String(item.id || "").trim(),
        title: String(item.title || resolveDisplaySubCategory(item) || "单品").trim(),
        image: getWardrobeImage(item) || defaultCloudImages.freshOfficeLook,
        category: String(item.category || "tops").trim()
      }))
      .filter((item) => item.id);

    this.setData({
      showPublishPanel: true,
      publishItems,
      publishSelectedIds: [],
      publishSelectedMap: {},
      publishTitle: "",
      publishCaption: "",
      publishScene: "通勤",
      publishSubmitting: false
    });
  },

  onClosePublishPanel() {
    if (this.data.publishSubmitting) {
      return;
    }
    this.setData({
      showPublishPanel: false
    });
  },

  onPublishPickItem(event) {
    const id = String(event.currentTarget.dataset.id || "").trim();
    if (!id) {
      return;
    }
    const currentIds = Array.isArray(this.data.publishSelectedIds)
      ? this.data.publishSelectedIds.slice()
      : [];
    const existingIndex = currentIds.indexOf(id);
    if (existingIndex >= 0) {
      currentIds.splice(existingIndex, 1);
    } else {
      if (currentIds.length >= 4) {
        wx.showToast({
          title: "一套穿搭最多选择 4 件单品",
          icon: "none"
        });
        return;
      }
      currentIds.push(id);
    }
    const nextMap = {};
    currentIds.forEach((itemId, index) => {
      nextMap[itemId] = index + 1;
    });
    this.setData({
      publishSelectedIds: currentIds,
      publishSelectedMap: nextMap
    });
  },

  onPublishTitleInput(event) {
    this.setData({
      publishTitle: event.detail.value || ""
    });
  },

  onPublishCaptionInput(event) {
    this.setData({
      publishCaption: event.detail.value || ""
    });
  },

  onPublishSceneTap(event) {
    const scene = String(event.currentTarget.dataset.scene || "").trim();
    if (!scene) {
      return;
    }
    this.setData({
      publishScene: scene
    });
  },

  async onPublishConfirm() {
    const state = app.getState();
    const authState = state.auth || defaultState.auth;
    const openId = String(authState.openId || "").trim();

    if (!openId) {
      wx.showToast({
        title: "登录后才能发布",
        icon: "none"
      });
      return;
    }

    const selectedIds = Array.isArray(this.data.publishSelectedIds) ? this.data.publishSelectedIds : [];
    const itemById = (this.data.publishItems || []).reduce((result, item) => {
      result[item.id] = item;
      return result;
    }, {});
    const selectedItems = selectedIds.map((id) => itemById[id]).filter(Boolean);
    const primaryItem = selectedItems[0];

    if (!primaryItem) {
      wx.showToast({
        title: "请至少选择 1 件单品",
        icon: "none"
      });
      return;
    }

    const caption = String(this.data.publishCaption || "").trim();
    if (!caption) {
      wx.showToast({
        title: "写一句穿搭说明吧",
        icon: "none"
      });
      return;
    }

    this.setData({
      publishSubmitting: true
    });

    try {
      await cloud.publishOutfitPost({
        outfitItemIds: selectedItems.map((item) => item.id),
        outfitItems: selectedItems.map((item) => ({
          id: item.id,
          title: item.title,
          category: item.category,
          image: item.image
        })),
        userProfile: state.userProfile || {},
        title: String(this.data.publishTitle || "").trim(),
        caption,
        sceneLabel: this.data.publishScene,
        image: primaryItem.image,
        category: primaryItem.category
      });

      this._remoteTransferLoaded = false;
      this.setData({
        showPublishPanel: false,
        publishSubmitting: false
      });
      this.syncPage();
      this.loadTransferPosts({ silent: true });
      wx.showToast({
        title: "穿搭已发布",
        icon: "none"
      });
    } catch (error) {
      console.warn("[inspiration] publish outfit failed", error);
      this.setData({
        publishSubmitting: false
      });
      const message = String((error && (error.message || error.errMsg)) || "").trim();
      const isIllegal =
        message.indexOf("CONTENT_ILLEGAL") >= 0 ||
        message.indexOf("IMAGE_ILLEGAL") >= 0 ||
        message.indexOf("内容") >= 0;
      wx.showToast({
        title: isIllegal ? "内容或图片未通过安全检测，请修改后重试" : "发布失败，请重试",
        icon: "none"
      });
    }
  }
});
